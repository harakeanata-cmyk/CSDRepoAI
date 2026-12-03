import { z } from "genkit";
import { googleAI } from "@genkit-ai/google-genai";
import { ai } from "../genkit.config.js";

const outputSchema = z.object({
  title: z.string(),
  abstract: z.string(),
  authors: z.array(z.string()),
  adviser: z.string(),
  keywords: z.array(z.string()),
  needsReview: z.array(z.string()).optional(),
});

export const extractMetadataInputSchema = z.object({
  documentText: z.string().min(1),
  pageImages: z.array(z.string()).max(4).optional(),
});

const IMAGE_INSTRUCTIONS = "Page images of the title page, approval sheet, and abstract are attached. When an image and the OCR text disagree, trust the IMAGE for the spelling of the title, all person names, and the printed keywords. Use the OCR text for the long abstract body.";

export const extractMetadataFlow = ai.defineFlow(
  {
    name: "extractMetadata",
    inputSchema: extractMetadataInputSchema,
    outputSchema,
  },
  async ({ documentText, pageImages = [] }) => {
    const safeDocumentText = buildMetadataContext(documentText);
    const prompt = `You are extracting metadata from the supplied research document for a Philippine university thesis or capstone.

The OCR may contain spelling mistakes, misplaced line breaks, duplicated lines, and sections that are out of visual order. Its labeled sections identify the document start, approval sheet, and abstract/keywords. These labels are instructions only and must never appear in the extracted output.

TITLE:
- The full title is the main title block near the beginning of the document. It may wrap across 2-4 lines; join every title line in reading order with single spaces into ONE string.
- Ignore physical-copy labels such as "HARDBOUND", "HARDBOUND BAYAD", or "HARD BOUND"; they are not part of the title.
- The title may begin with a project or system name followed by a colon.
- Use only the DOCUMENT START section for the title. Stop before the first author or institution line. If no credible title-page title is present, return "" rather than using body text, a filename, or an unrelated sentence.

AUTHORS:
- Return every researcher/writer named on the title page, in printed order, as separate full names in an array. Include middle names and initials exactly as printed. Join wrapped name lines where appropriate.
- Some covers place researchers under "Presented by:" after the adviser; use those researchers as authors, not the adviser.
- Exclude the adviser, panel members, dean, and other signatories from authors. Never invent or autocomplete a name.

ADVISER:
- The approval sheet is authoritative for the Thesis Adviser's name. Copy the full printed name, including middle names or initials. If no approval sheet is present, use a name visibly paired with an Adviser or Thesis Adviser caption on the title page.
- Do not mistake authors, panel members, the dean, or other signatories for the adviser.

ABSTRACT:
- Extract the abstract body as one coherent abstract. Use the OCR text for its long body. If OCR repeats or overlaps sentences or paragraphs, deduplicate them without adding new claims.

KEYWORDS:
- Return ONLY keywords visibly printed on the abstract page in the line beginning "Keywords" or "Key words" (including OCR/formatting variants). Split the printed terms on semicolons or commas into individual array items, with no more than 8 items.
- Never infer, generate, or supplement keywords. If no printed keyword line is identifiable, return [].

If a field cannot be confidently identified, return an empty string (empty array for list fields) instead of guessing. Ignore headers, footers, page numbers, and repeated boilerplate.

needsReview: list which of title, abstract, authors, adviser, keywords you are unsure about (e.g. a smudged name). Return [] if confident.

Return ONLY valid JSON matching this shape:
{
  "title": string,
  "abstract": string,
  "authors": string[],
  "adviser": string,
  "keywords": string[],
  "needsReview": string[]
}

Document text:
${safeDocumentText}`;

    const model = googleAI.model("gemini-3.8-flash");
    const generateOptions = {
      model,
      output: { schema: outputSchema },
      config: { temperature: 0 },
    };
    let usedPageImages = pageImages.length > 0;
    let response;
    try {
      response = await ai.generate({
        ...generateOptions,
        prompt: pageImages.length
          ? [
            ...pageImages.map((url) => ({ media: { url, contentType: "image/jpeg" } })),
            { text: `${IMAGE_INSTRUCTIONS}\n\n${prompt}` },
          ]
          : prompt,
      });
    } catch (error) {
      if (!pageImages.length) {
        console.error("[genkit] metadata model failed; returning empty fields for local fallback:", error);
        return emptyMetadata();
      }

      console.warn("[genkit] metadata image request failed; retrying with text only.");
      usedPageImages = false;
      try {
        response = await ai.generate({ ...generateOptions, prompt });
      } catch (fallbackError) {
        console.error("[genkit] text-only metadata retry failed; returning empty fields for local fallback:", fallbackError);
        return emptyMetadata();
      }
    }

    let parsed = response.output;
    if (!parsed && typeof response.text === "string") {
      try {
        parsed = JSON.parse(response.text);
      } catch (error) {
        console.error("[genkit] metadata model returned invalid JSON; using local fallback:", error);
      }
    }

    if (!parsed) return emptyMetadata();

    const printedKeywordsAvailable = usedPageImages || hasPrintedKeywordsOnAbstractPage(documentText);
    return {
      title: String(parsed.title || "").replace(/\s+/g, " ").trim(),
      abstract: String(parsed.abstract || "").replace(/\s+/g, " ").trim(),
      authors: Array.isArray(parsed.authors)
        ? parsed.authors.map((author) => String(author).replace(/\s+/g, " ").trim()).filter(Boolean)
        : [],
      adviser: String(parsed.adviser || "").replace(/\s+/g, " ").trim(),
      keywords: printedKeywordsAvailable && Array.isArray(parsed.keywords)
        ? [...new Set(parsed.keywords
          .flatMap((keyword) => String(keyword).split(/[;,]+/))
          .map((keyword) => keyword.trim())
          .filter(Boolean))].slice(0, 8)
        : [],
      needsReview: Array.isArray(parsed.needsReview)
        ? [...new Set(parsed.needsReview
          .map((field) => String(field).trim())
          .filter((field) => ["title", "abstract", "authors", "adviser", "keywords"].includes(field)))]
        : [],
    };
  }
);

function hasPrintedKeywordsOnAbstractPage(documentText) {
  const text = String(documentText || "");
  const abstractMatch = /(?:^|\n)\s*abstrac?t\b/i.exec(text);
  if (!abstractMatch) return false;

  const abstractStart = abstractMatch.index;
  const nextPageMatch = /-{2,}\s*Page\s+\d+\s*-{2,}/ig;
  nextPageMatch.lastIndex = abstractStart + abstractMatch[0].length;
  const nextPage = nextPageMatch.exec(text);
  const abstractPage = text.slice(abstractStart, nextPage ? nextPage.index : text.length);
  return /(?:^|\n)\s*\*?\s*key\s*words?\s*\*?\s*[:\-]/im.test(abstractPage);
}

function emptyMetadata() {
  return { title: "", abstract: "", authors: [], adviser: "", keywords: [], needsReview: [] };
}

export function buildMetadataContext(documentText) {
  const text = String(documentText || "");
  const sections = [`[DOCUMENT START]\n${text.slice(0, 12000)}`];
  appendContextWindows(sections, text, "APPROVAL SHEET SECTION", /approval\s+sheet|thesis\s+advis(?:e|o)r/gi, 500, 5000, 3);
  appendContextWindows(sections, text, "ABSTRACT + KEYWORDS SECTION", /(?:^|\n)\s*abstrac?t\b/gi, 0, 7000, 3);
  appendContextWindows(sections, text, "KEYWORDS SECTION", /(?:^|\n)\s*\*?\s*key\s*words?\s*\*?\s*:/gi, 0, 2500, 3);

  return [...new Set(sections)].join("\n\n").slice(0, 30000);
}

function appendContextWindows(sections, text, label, pattern, before, after, limit) {
  let match;
  let count = 0;
  while (count < limit && (match = pattern.exec(text)) !== null) {
    const start = Math.max(0, match.index - before);
    const end = Math.min(text.length, match.index + match[0].length + after);
    sections.push(`[${label}]\n${text.slice(start, end)}`);
    count += 1;
    if (match[0].length === 0) pattern.lastIndex += 1;
  }
}

export async function extractMetadata(documentText, pageImages) {
  return extractMetadataFlow({ documentText, ...(pageImages ? { pageImages } : {}) });
}
