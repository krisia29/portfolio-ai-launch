import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canRetire, retireSchema } from "./module-archive";

/** Retire or restore a module. Retiring never deletes it or any student work. */
export const setModuleRetired = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => retireSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { data: roles, error: roleError } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
    if (roleError || !canRetire((roles ?? []).map((row) => row.role))) throw new Error("Only admins can retire or restore modules.");
    const { data: row, error } = await context.supabase
      .from("modules")
      .update({ retired_at: data.retired ? new Date().toISOString() : null })
      .eq("id", data.id)
      .select("id")
      .single();
    if (error || !row) throw new Error("Unable to update this module.");
    return { id: row.id };
  });

/** Retire or restore a single activity. */
export const setActivityRetired = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => retireSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { data: roles, error: roleError } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
    if (roleError || !canRetire((roles ?? []).map((row) => row.role))) throw new Error("Only admins can retire or restore activities.");
    const { data: row, error } = await context.supabase
      .from("assignments")
      .update({ retired_at: data.retired ? new Date().toISOString() : null })
      .eq("id", data.id)
      .select("id")
      .single();
    if (error || !row) throw new Error("Unable to update this activity.");
    return { id: row.id };
  });
