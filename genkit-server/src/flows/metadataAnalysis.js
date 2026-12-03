import { z } from "genkit";
import { googleAI } from "@genkit-ai/google-genai";
import { ai } from "../genkit.config.js";
import { SDG_LIST } from "../../../src/lib/sdgList.js";

const metadataSchema = z.object({
  category: z.string(),
  keywords: z.array(z.string()),
  sdgTags: z.array(z.number().int()),
  sdgNames: z.array(z.string()),
});

export const metadataAnalysisFlow = ai.defineFlow(
  {
    name: "metadataAnalysis",
    inputSchema: z.object({
      title: z.string().optional().default(""),
      abstract: z.string().optional().default(""),
      keywords: z.string().optional().default(""),
      text: z.string().min(1),
    }),
    outputSchema: metadataSchema,
  },
  async ({ title, abstract, keywords, text }) => {
    const prompt = `You are analyzing a research submission.

Analyze the manuscript text below and return JSON with exactly these keys:
- category: the best matching research category
- keywords: an array of up to 8 relevant keywords
- sdgTags: an array of at most 3 integers from 1 to 17
- sdgNames: the official SDG titles matching those ids

Use the title, abstract, and current keywords as the main evidence for SDG classification. Use manuscript text only as a tie-breaker.
Include an SDG only when the title, abstract, or keywords clearly state a problem, population, or outcome that directly serves it. Do not tag an SDG just because a technology is used (for example, do not add SDG 9 to every software project). Return [] when unsure. SDG ids must be integers from 1 through 17 only, with no duplicates.
The sdgNames array must use the official titles that correspond to the returned ids, in the same order.

Title (main evidence):
${title || ""}

Abstract (main evidence):
${abstract || ""}

Printed keywords (main evidence):
${keywords || ""}

Manuscript text (tie-breaker only):
${text}

Return only valid JSON.`;

    const response = await ai.generate({
      model: googleAI.model("gemini-3.8-flash"),
      prompt,
      config: { temperature: 0 },
    });

    const parsed = parseMetadataResponse(response.text);
    const sdgClassification = validateSdgClassification(parsed.sdgTags);
    return {
      category: parsed.category || "Computer Studies",
      keywords: parsed.keywords || [],
      ...sdgClassification,
    };
  }
);

export function validateSdgClassification(tags) {
  const sdgTags = [...new Set(
    (Array.isArray(tags) ? tags : [])
      .map((tag) => Number(tag))
      .filter((tag) => Number.isInteger(tag) && tag >= 1 && tag <= 17)
  )].slice(0, 3);

  return {
    sdgTags,
    sdgNames: sdgTags
      .map((id) => SDG_LIST.find((sdg) => sdg.id === id)?.title)
      .filter(Boolean),
  };
}

function parseMetadataResponse(rawText) {
  const cleaned = String(rawText || "").trim();
  const jsonText = cleaned.startsWith("```")
    ? cleaned.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim()
    : cleaned;

  const parsed = JSON.parse(jsonText);
  return {
    category: String(parsed.category || "Computer Studies").trim(),
    keywords: Array.isArray(parsed.keywords)
      ? parsed.keywords.map((keyword) => String(keyword).trim()).filter(Boolean).slice(0, 8)
      : [],
    sdgTags: Array.isArray(parsed.sdgTags)
      ? parsed.sdgTags.map((tag) => Number(tag)).filter((tag) => Number.isInteger(tag))
      : [],
    sdgNames: Array.isArray(parsed.sdgNames)
      ? parsed.sdgNames.map((name) => String(name).trim()).filter(Boolean)
      : [],
  };
}
