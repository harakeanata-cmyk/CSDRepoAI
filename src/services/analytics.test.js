import test from "node:test";
import assert from "node:assert/strict";
import { supabase } from "../lib/supabaseClient.js";
import { exportSummaryCsv, getUserAnalytics, summarizeAnalytics } from "./analytics.js";

const PAPERS = [
  { id: 1, title: "Flood Alert App", status: "approved", academic_year: "2025-2026", program: "BSIT", source: "digital", keywords: ["Flood", "mobile"], sdg_tags: [11, 13], view_count: 30, download_count: 4 },
  { id: 2, title: "Library Chatbot", status: "pending", academic_year: "2025-2026", program: "BLIS", source: "ocr_scanned", keywords: ["chatbot", " flood "], sdg_tags: [4], view_count: 5, download_count: 0 },
  { id: 3, title: "Clinic Records", status: "rejected", academic_year: "2024-2025", program: "BSCS", source: "digital", keywords: [], sdg_tags: [3], view_count: 0, download_count: 9 },
  { id: 4, title: "Archived Thesis", status: "approved", academic_year: null, program: "", source: "manual", keywords: ["mobile"], sdg_tags: [11] },
  { id: 5, title: "Withdrawn Paper", status: "withdrawn", academic_year: "2025-2026", program: "BSIT", source: "digital" },
  { id: 6, title: "Deleted Paper", status: "approved", academic_year: "2025-2026", program: "BSIT", source: "digital", is_active: false },
  { id: 7, title: "Under Review Paper", status: "under_review", academic_year: "2024-2025", program: "BSIT", source: "digital" },
];

test("summarizeAnalytics counts papers by status and leaves out withdrawn and deactivated ones", () => {
  const summary = summarizeAnalytics(PAPERS);
  assert.equal(summary.totalSubmissions, 5);
  assert.equal(summary.approved, 2);
  assert.equal(summary.pending, 2, "pending + under_review");
  assert.equal(summary.rejected, 1);
  assert.equal(summary.withdrawn, 1);
  assert.deepEqual(summary.bySource, { digital: 3, ocr: 1, other: 1 });
  assert.ok(summary.rawPapers.every(({ id }) => id !== 5 && id !== 6));
});

test("summarizeAnalytics builds the submitted-vs-published chart per academic year", () => {
  assert.deepEqual(summarizeAnalytics(PAPERS).byYear, [
    { name: "2024-2025", total: 2, published: 0 },
    { name: "2025-2026", total: 2, published: 1 },
    { name: "Unknown", total: 1, published: 1 },
  ]);
});

test("summarizeAnalytics builds the research-per-program chart", () => {
  assert.deepEqual(summarizeAnalytics(PAPERS).byProgram, [
    { name: "BLIS", count: 1 },
    { name: "BSCS", count: 1 },
    { name: "BSIT", count: 2 },
    { name: "Unknown", count: 1 },
  ]);
});

test("summarizeAnalytics counts SDGs and keywords, ignoring case and spaces", () => {
  const summary = summarizeAnalytics(PAPERS);
  assert.deepEqual(summary.sdgCounts[0], { sdg: "SDG 11", count: 2 });
  assert.equal(summary.sdgCounts.length, 4);
  assert.deepEqual(summary.byKeyword.slice(0, 2), [{ keyword: "flood", count: 2 }, { keyword: "mobile", count: 2 }]);
});

test("summarizeAnalytics ranks most viewed and downloaded, skipping zero counts", () => {
  const summary = summarizeAnalytics(PAPERS);
  assert.deepEqual(summary.mostViewed.map(({ id }) => id), [1, 2]);
  assert.deepEqual(summary.mostDownloaded.map(({ id }) => id), [3, 1]);
});

test("summarizeAnalytics lists titles by program without rejected papers", () => {
  const { titlesByProgram } = summarizeAnalytics(PAPERS);
  assert.deepEqual(titlesByProgram.map(({ program }) => program), ["BLIS", "BSIT", "Unknown"]);
  assert.deepEqual(titlesByProgram[1].titles.map(({ title }) => title), ["Flood Alert App", "Under Review Paper"]);
});

test("summarizeAnalytics returns empty totals when there are no papers", () => {
  const summary = summarizeAnalytics();
  assert.equal(summary.totalSubmissions, 0);
  assert.deepEqual(summary.byYear, []);
  assert.deepEqual(summary.sdgCounts, []);
});

test("getUserAnalytics counts users by role and active status", async (t) => {
  t.mock.method(supabase, "from", () => ({
    select: async () => ({
      data: [
        { role: "student", is_active: true },
        { role: "student", is_active: false },
        { role: "faculty", is_active: true },
        { role: "admin", is_active: true },
      ],
      error: null,
    }),
  }));

  assert.deepEqual(await getUserAnalytics(), {
    total: 4,
    byRole: { student: 2, faculty: 1, admin: 1 },
    active: 3,
    inactive: 1,
  });
});

test("getUserAnalytics passes database errors on", async (t) => {
  t.mock.method(supabase, "from", () => ({ select: async () => ({ data: null, error: new Error("permission denied") }) }));
  await assert.rejects(getUserAnalytics(), /permission denied/);
});

test("exportSummaryCsv downloads a CSV report with one row per paper", async (t) => {
  let blob = null;
  let clicked = null;
  t.mock.method(URL, "createObjectURL", (value) => { blob = value; return "blob:report"; });
  t.mock.method(URL, "revokeObjectURL", () => {});
  globalThis.document = { createElement: () => ({ click() { clicked = this; } }) };
  t.after(() => { delete globalThis.document; });

  exportSummaryCsv([
    { title: "Flood Alert, Mobile", status: "approved", source: "ocr_scanned", academic_year: "2025-2026", program: "BSIT", sdg_tags: [11, 13], view_count: 3, created_at: "2026-01-15" },
  ]);

  const lines = (await blob.text()).split("\n");
  assert.equal(lines[0], "Title,Status,Source,Academic Year,Program,SDG Tags,Views,Downloads,Date Submitted");
  assert.match(lines[1], /^"Flood Alert, Mobile",approved,OCR digitization,2025-2026,BSIT,11; 13,3,0,/);
  assert.match(clicked.download, /^csdrepoai-research-report-\d{4}-\d{2}-\d{2}\.csv$/);
});
