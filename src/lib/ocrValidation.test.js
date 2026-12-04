import test from "node:test";
import assert from "node:assert/strict";
import { validateOcrResearchRecord } from "./ocrValidation.js";
import { stripPageMarkers } from "../services/ocrTextUtils.js";

const OCR_TEXT = `
--- page 1 ---
Barangay Disaster Response Mobile Application
A thesis presented to the College of Computer Studies
Notre Dame of Marbel University
By Maria Santos and Juan Reyes
Adviser: Ana Cruz
Panel members: Pedro Lopez, Liza Garcia
--- page 2 ---
Abstract
This study developed a mobile application that helps barangay officials coordinate disaster response
during typhoons and floods. The research used a descriptive design with a survey of residents and
officials. Findings show that the application improved the speed of emergency alerts, evacuation
tracking and relief distribution in the community.
Keywords: disaster response, mobile application, barangay, emergency alerts
Introduction
Natural hazards regularly affect communities in Mindanao and local governments need reliable tools.
Methodology
Participants answered a validated questionnaire and data analysis used weighted mean scores.
`;

const VALID_RECORD = {
  ocrText: OCR_TEXT,
  title: "Barangay Disaster Response Mobile Application",
  authors: ["Maria Santos", "Juan Reyes"],
  adviser: "Ana Cruz",
  panelMembers: ["Pedro Lopez", "Liza Garcia"],
  abstract: "This study developed a mobile application that helps barangay officials coordinate disaster response during typhoons and floods. The research used a descriptive design with a survey of residents and officials.",
  keywords: ["disaster response", "mobile application", "barangay"],
  sdgTags: [11],
};

test("a complete record that matches the scanned paper passes", () => {
  assert.deepEqual(validateOcrResearchRecord(VALID_RECORD), { ok: true, message: "" });
});

test("a scan with too little readable text is rejected", () => {
  const result = validateOcrResearchRecord({ ...VALID_RECORD, ocrText: "Barangay Disaster Response study introduction" });
  assert.equal(result.ok, false);
  assert.match(result.message, /enough readable text/);
});

test("text that is not a research paper is rejected", () => {
  const story = "Once upon a time a happy dog ran across the green field near the old house by the river. ".repeat(8);
  const result = validateOcrResearchRecord({ ...VALID_RECORD, ocrText: story });
  assert.equal(result.ok, false);
  assert.match(result.message, /does not look like research-paper content/);
});

test("garbled OCR where one word dominates is rejected", () => {
  const garbled = `Abstract introduction research study ${"lorem ".repeat(120)}`;
  const result = validateOcrResearchRecord({ ...VALID_RECORD, ocrText: garbled });
  assert.equal(result.ok, false);
  assert.match(result.message, /too repetitive or garbled/);
});

test("a missing title is rejected", () => {
  assert.equal(validateOcrResearchRecord({ ...VALID_RECORD, title: "  " }).message, "Enter a research title before archiving.");
});

test("a title that is not in the scanned paper is rejected", () => {
  const result = validateOcrResearchRecord({ ...VALID_RECORD, title: "Quantum Blockchain Payroll Platform" });
  assert.equal(result.ok, false);
  assert.match(result.message, /title does not match/);
});

test("author names must appear in the paper and contain only name characters", () => {
  assert.match(validateOcrResearchRecord({ ...VALID_RECORD, authors: ["Zeus Olympus"] }).message, /author names/);
  assert.match(validateOcrResearchRecord({ ...VALID_RECORD, authors: ["Maria Santos 123"] }).message, /author names/);
  assert.equal(validateOcrResearchRecord({ ...VALID_RECORD, authors: "Maria Santos, Juan Reyes" }).ok, true);
});

test("the adviser and panel members must appear in the paper", () => {
  assert.match(validateOcrResearchRecord({ ...VALID_RECORD, adviser: "Zeus Olympus" }).message, /adviser name/);
  assert.match(validateOcrResearchRecord({ ...VALID_RECORD, panelMembers: ["Zeus Olympus"] }).message, /panel-member/);
  assert.equal(validateOcrResearchRecord({ ...VALID_RECORD, adviser: "" }).ok, true, "adviser is optional");
});

test("an abstract that is too short is rejected", () => {
  const result = validateOcrResearchRecord({ ...VALID_RECORD, abstract: "A short mobile application summary." });
  assert.match(result.message, /abstract is too short/);
});

test("keywords must mostly match the paper", () => {
  assert.match(validateOcrResearchRecord({ ...VALID_RECORD, keywords: ["astronomy", "chemistry"] }).message, /keywords/);
  assert.match(validateOcrResearchRecord({ ...VALID_RECORD, keywords: ["barangay", "12345"] }).message, /keywords/);
});

test("an SDG with no supporting words gives a warning but does not block archiving", () => {
  const result = validateOcrResearchRecord({ ...VALID_RECORD, sdgTags: [14] });
  assert.equal(result.ok, true);
  assert.match(result.warning, /SDG 14/);
});

test("stripPageMarkers removes page separators and extra blank lines", () => {
  assert.equal(stripPageMarkers("--- Page 1 ---\nFirst page\n\n\n\n--- page 2 ---\r\nSecond page"), "First page\n\nSecond page");
  assert.equal(stripPageMarkers(""), "");
  assert.equal(stripPageMarkers(null), "");
});
