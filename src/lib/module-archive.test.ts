import { test } from "node:test";
import assert from "node:assert/strict";
import { activeModules, canRetire, moduleStatus } from "./module-archive";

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
