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

/** Report label for a submission's module. */
export function moduleStatus(moduleRetiredAt?: string | null, activityRetiredAt?: string | null) {
  return moduleRetiredAt || activityRetiredAt ? "Retired" : "Current";
}
