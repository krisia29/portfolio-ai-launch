import { test } from "node:test";
import assert from "node:assert/strict";
import { activeModules, canRetire, courseProgress, moduleStatus } from "./module-archive";

test("only admins may retire or restore modules", () => {
  assert.equal(canRetire(["admin"]), true);
  assert.equal(canRetire(["teacher"]), false);
  assert.equal(canRetire(["student"]), false);
});
test("retired modules and retired activities are hidden from the current cohort", () => {
  const modules = [
    { id: "m1", retired_at: null, assignments: [{ id: "a1", retired_at: null }, { id: "a2", retired_at: "2026-12-14T00:00:00Z" }] },
    { id: "m2", retired_at: "2026-12-14T00:00:00Z", assignments: [{ id: "a3", retired_at: null }] },
  ];
  const visible = activeModules(modules);
  assert.deepEqual(visible.map((m) => m.id), ["m1"]);
  assert.deepEqual(visible[0]?.assignments.map((a) => a.id), ["a1"]);
});
test("reports label work from a retired module or activity as Retired", () => {
  assert.equal(moduleStatus(null, null), "Current");
  assert.equal(moduleStatus("2026-12-14T00:00:00Z", null), "Retired");
  assert.equal(moduleStatus(null, "2026-12-14T00:00:00Z"), "Retired");
});

test("approved work in a retired module cannot inflate current course progress", () => {
  const assignments = Array.from({ length: 20 }, (_, i) => ({ id: `a${i}`, status: "published" }));
  const modules = [
    { assignments: assignments.slice(0, 17) },
    { retired_at: "2026-12-16T00:00:00Z", assignments: assignments.slice(17) },
  ];
  const submissions = assignments.map((a) => ({ assignment_id: a.id, status: "approved" }));
  assert.deepEqual(courseProgress(modules, submissions), { total: 17, approved: 17, percent: 100 });
  assert.equal(submissions.length, 20);
  assert.deepEqual(courseProgress(modules, [submissions[0], ...submissions.slice(17)].filter((s) => s !== undefined)),
    { total: 17, approved: 1, percent: 6 });
});

test("retired and unpublished activities do not count in either side of progress", () => {
  const modules = [{ assignments: [
    { id: "active", status: "published" },
    { id: "retired", status: "published", retired_at: "2026-12-16T00:00:00Z" },
    { id: "draft", status: "draft" },
  ] }];
  const submissions = ["active", "retired", "draft"].map((id) => ({ assignment_id: id, status: "approved" }));
  assert.deepEqual(courseProgress(modules, submissions), { total: 1, approved: 1, percent: 100 });
});

test("multiple approved submissions for one activity count only once", () => {
  const modules = [{ assignments: [{ id: "a1", status: "published" }, { id: "a2", status: "published" }] }];
  assert.deepEqual(courseProgress(modules, [
    { assignment_id: "a1", status: "approved" },
    { assignment_id: "a1", status: "approved" },
    { assignment_id: "a2", status: "submitted" },
  ]), { total: 2, approved: 1, percent: 50 });
});

test("progress is zero when all activities are retired", () => {
  assert.deepEqual(courseProgress([
    { retired_at: "2026-12-16T00:00:00Z", assignments: [{ id: "a1", status: "published" }] },
  ], [{ assignment_id: "a1", status: "approved" }]), { total: 0, approved: 0, percent: 0 });
});
