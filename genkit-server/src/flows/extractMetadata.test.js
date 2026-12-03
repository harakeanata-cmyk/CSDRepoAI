import test from "node:test";
import assert from "node:assert/strict";
import { ai } from "../genkit.config.js";
import { buildMetadataContext, extractMetadataFlow, extractMetadataInputSchema } from "./extractMetadata.js";

const titlePage = `
END-TO-END TRANSFORMER-BASED SPEECH-TO-TEXT NEURAL MACHINE TRANSLATION
FOR THE LOW-RESOURCE TBOLI-ENGLISH LANGUAGE PAIR
Chrissandra Marchelle L. Bautista
Crislyn Joy D. Delgado
Notre Dame of Marbel University
`;

const approvalSheet = `
Approval Sheet
Vince Marc B. Sabado, MSIT
Thesis Adviser
`;

const abstract = `
Abstract
This study presents a Tboli-to-English speech translation Android application using automatic speech recognition and machine translation. The system supports a critically underrepresented indigenous language.
Key words: speech recognition; machine translation; Tboli-English
`;

test("buildMetadataContext preserves adviser and abstract sections after the old 12000-character limit", () => {
  const rawText = `${titlePage}${"\nMethodology body text. ".repeat(550)}${approvalSheet}${abstract}`;
  assert.ok(rawText.indexOf("Approval Sheet") > 12000);
  assert.ok(rawText.indexOf("Abstract") > 12000);

  const context = buildMetadataContext(rawText);

  assert.match(context, /\[DOCUMENT START\]/);
  assert.match(context, /\[APPROVAL SHEET SECTION\][\s\S]*Vince Marc B\. Sabado, MSIT[\s\S]*Thesis Adviser/);
  assert.match(context, /\[ABSTRACT \+ KEYWORDS SECTION\][\s\S]*This study presents a Tboli-to-English speech translation Android application/);
  assert.match(context, /Key words: speech recognition; machine translation; Tboli-English/);
  assert.doesNotMatch(context, /\[PANEL MEMBERS SECTION\]/);
});

test("extractMetadata works without page images and returns needsReview as an array", async () => {
  const originalGenerate = ai.generate;
  const response = {
    title: "Complete Thesis Title",
    abstract: "A coherent abstract body that is long enough to represent the complete research abstract.",
    authors: ["Juan A. Dela Cruz", "Maria L. Santos"],
    adviser: "Vince Marc B. Sabado",
    keywords: ["speech recognition"],
    needsReview: ["adviser"],
  };
  let promptType;
  let generationConfig;
  ai.generate = async ({ prompt, config }) => {
    promptType = typeof prompt;
    generationConfig = config;
    return { output: response };
  };

  try {
    const result = await extractMetadataFlow({ documentText: `${titlePage}${abstract}` });
    assert.equal(promptType, "string");
    assert.deepEqual(generationConfig, { temperature: 0 });
    assert.deepEqual(result.authors, ["Juan A. Dela Cruz", "Maria L. Santos"]);
    assert.deepEqual(result.needsReview, ["adviser"]);
    assert.equal("panelMembers" in result, false);
  } finally {
    ai.generate = originalGenerate;
  }
});

test("extractMetadata input accepts no images and rejects more than four", () => {
  assert.equal(extractMetadataInputSchema.safeParse({ documentText: "A thesis document." }).success, true);
  assert.equal(extractMetadataInputSchema.safeParse({
    documentText: "A thesis document.",
    pageImages: Array.from({ length: 5 }, () => "data:image/jpeg;base64,"),
  }).success, false);
});

test("text-only extraction never returns keywords without a printed abstract-page keyword line", async () => {
  const originalGenerate = ai.generate;
  ai.generate = async () => ({
    output: {
      title: "Complete Thesis Title",
      abstract: "A coherent abstract body that is long enough to represent the complete research abstract.",
      authors: [],
      adviser: "",
      keywords: ["invented term"],
      needsReview: [],
    },
  });

  try {
    const result = await extractMetadataFlow({
      documentText: "A complete title.\nAbstract\nA full abstract body without a printed keyword line.",
    });
    assert.deepEqual(result.keywords, []);
  } finally {
    ai.generate = originalGenerate;
  }
});

test("retries a failed image request once with text only", async () => {
  const originalGenerate = ai.generate;
  const prompts = [];
  let generationConfig;
  ai.generate = async ({ prompt, config }) => {
    prompts.push(prompt);
    generationConfig = config;
    if (prompts.length === 1) throw new Error("image request failed");
    return {
      output: {
        title: "Complete Thesis Title",
        abstract: "",
        authors: [],
        adviser: "",
        keywords: [],
        needsReview: [],
      },
    };
  };

  try {
    const result = await extractMetadataFlow({
      documentText: "A thesis document.",
      pageImages: ["data:image/jpeg;base64,encoded"],
    });
    assert.equal(Array.isArray(prompts[0]), true);
    assert.deepEqual(prompts[0][0], { media: { url: "data:image/jpeg;base64,encoded", contentType: "image/jpeg" } });
    assert.match(prompts[0][1].text, /^Page images of the title page, approval sheet, and abstract are attached\./);
    assert.equal(typeof prompts[1], "string");
    assert.deepEqual(generationConfig, { temperature: 0 });
    assert.ok(result.title);
  } finally {
    ai.generate = originalGenerate;
  }
});
