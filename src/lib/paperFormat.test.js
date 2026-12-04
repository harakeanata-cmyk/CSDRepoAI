import test from "node:test";
import assert from "node:assert/strict";
import { comparePaperFormats, detectPaperFormat, formatSectionLabels } from "./paperFormat.js";

const STANDARD_PAPER = [
  "CHAPTER I",
  "Introduction",
  "Background of the study ...",
  "CHAPTER II",
  "Review of Related Literature",
  "CHAPTER III",
  "Research Methodology",
  "CHAPTER IV",
  "Results and Discussion",
  "CHAPTER V",
  "Summary, Conclusions, and Recommendations",
].join("\n");

const ALL_SECTIONS = ["introduction", "relatedWork", "methodology", "results", "conclusion"];

test("detectPaperFormat finds the standard thesis chapters in order", () => {
  assert.deepEqual(detectPaperFormat(STANDARD_PAPER), ALL_SECTIONS);
});

test("detectPaperFormat understands chapter prefixes and numbered headings", () => {
  const text = "Chapter 1: Introduction of the Study\n2. Literature Review\n3.1 Research Design\n--- page 12 ---\nPresentation, Analysis and Interpretation of Data";
  assert.deepEqual(detectPaperFormat(text), ["introduction", "relatedWork", "methodology", "results"]);
});

test("detectPaperFormat counts each section once and ignores page noise", () => {
  const text = "Introduction\nPage 3\nIntroduction\n12\nConclusions";
  assert.deepEqual(detectPaperFormat(text), ["introduction", "conclusion"]);
});

test("detectPaperFormat returns nothing for empty or unrelated text", () => {
  assert.deepEqual(detectPaperFormat(""), []);
  assert.deepEqual(detectPaperFormat(null), []);
  assert.deepEqual(detectPaperFormat("Grocery list\nEggs\nMilk"), []);
});

test("comparePaperFormats needs at least five readable reference papers", () => {
  const result = comparePaperFormats(STANDARD_PAPER, [STANDARD_PAPER, STANDARD_PAPER]);
  assert.equal(result.status, "insufficient");
  assert.equal(result.comparedPapers, 2);
});

test("comparePaperFormats needs at least three sections in the new paper", () => {
  const references = Array(5).fill(STANDARD_PAPER);
  assert.equal(comparePaperFormats("Introduction\nConclusion", references).status, "insufficient");
});

test("comparePaperFormats reports a match when the paper follows the usual format", () => {
  const result = comparePaperFormats(STANDARD_PAPER, Array(5).fill(STANDARD_PAPER));
  assert.equal(result.status, "match");
  assert.deepEqual(result.commonSections, ALL_SECTIONS);
  assert.deepEqual(result.missingSections, []);
  assert.equal(result.comparedPapers, 5);
});

test("comparePaperFormats flags a paper missing two or more usual sections", () => {
  const candidate = "Introduction\nResearch Methodology\nResults";
  const result = comparePaperFormats(candidate, Array(5).fill(STANDARD_PAPER));
  assert.equal(result.status, "different");
  assert.deepEqual(result.missingSections, ["relatedWork", "conclusion"]);
});

test("formatSectionLabels turns section keys into readable labels", () => {
  assert.deepEqual(formatSectionLabels(["introduction", "results", "unknown"]), ["Introduction", "Results and Discussion"]);
  assert.deepEqual(formatSectionLabels(null), []);
});
