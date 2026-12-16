import { z } from "zod";

export const retireSchema = z.object({ id: z.string().uuid(), retired: z.boolean() });

type Retirable = { retired_at?: string | null };

/** Only admins may retire or restore modules and activities. */
export function canRetire(roles: readonly string[]) {
  return roles.includes("admin");
}

/** What the current cohort sees: retired modules and retired activities are left out. */
export function activeModules<A extends Retirable, M extends Retirable & { assignments?: A[] | null }>(modules: readonly M[]): M[] {
  return modules
    .filter((m) => !m.retired_at)
    .map((m) => ({ ...m, assignments: (m.assignments ?? []).filter((a) => !a.retired_at) }));
}

/** Course progress counts each active, published activity once; archived work stays in submission totals. */
export function courseProgress(
  modules: readonly (Retirable & { assignments?: (Retirable & { id: string; status: string })[] | null })[],
  submissions: readonly { assignment_id: string; status: string }[],
) {
  const activityIds = new Set(activeModules(modules).flatMap((m) =>
    (m.assignments ?? []).filter((a) => a.status === "published").map((a) => a.id),
  ));
  const approvedIds = new Set(submissions
    .filter((s) => s.status === "approved" && activityIds.has(s.assignment_id))
    .map((s) => s.assignment_id));
  const total = activityIds.size;
  const approved = approvedIds.size;
  return { total, approved, percent: total ? Math.round(approved / total * 100) : 0 };
}

/** Report label for a submission's module. */
export function moduleStatus(moduleRetiredAt?: string | null, activityRetiredAt?: string | null) {
  return moduleRetiredAt || activityRetiredAt ? "Retired" : "Current";
}
