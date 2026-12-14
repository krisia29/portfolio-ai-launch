import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Archive, ChevronDown, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { setActivityRetired, setModuleRetired } from "@/lib/module-archive.functions";

/** Admin-only: retire or restore modules and activities without deleting any student work. */
export function ModuleArchivePanel() {
  const qc = useQueryClient();
  const [open, setOpen] = useState<string | null>(null);
  const retireModule = useServerFn(setModuleRetired);
  const retireActivity = useServerFn(setActivityRetired);

  const { data: modules = [] } = useQuery({
    queryKey: ["adminModules"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("modules")
        .select("id, title, order_index, retired_at, assignments(id, title, retired_at, created_at)")
        .order("order_index");
      if (error) throw error;
      return data ?? [];
    },
  });

  const mutation = useMutation({
    mutationFn: async (v: { kind: "module" | "activity"; id: string; retired: boolean }) =>
      v.kind === "module" ? retireModule({ data: { id: v.id, retired: v.retired } }) : retireActivity({ data: { id: v.id, retired: v.retired } }),
    onSuccess: (_r, v) => {
      toast.success(v.retired ? "Retired. Existing student work is kept in the archive." : "Restored for students.");
      for (const key of ["adminModules", "modules", "module", "archiveGroups"]) qc.invalidateQueries({ queryKey: [key] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save"),
  });

  const toggle = (kind: "module" | "activity", id: string, name: string, retired: boolean) => {
    if (retired && !window.confirm(`Retire "${name}"? Students will no longer see it. All existing submissions stay saved in the archive, and you can restore it at any time.`)) return;
    mutation.mutate({ kind, id, retired });
  };

  return (
    <section className="mt-10 rounded-2xl border bg-card p-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-xl font-display font-semibold inline-flex items-center gap-2">
            <Archive className="w-5 h-5 text-primary" /> Modules &amp; archive
          </h2>
          <p className="mt-1 text-sm text-muted-foreground max-w-xl">
            Retire a module or activity to hide it from students. Nothing is deleted — every submission and file stays
            saved under its original module and cohort.
          </p>
        </div>
        <Button size="sm" variant="outline" asChild>
          <Link to="/archive">Open submission archive</Link>
        </Button>
      </div>
      <div className="mt-4 divide-y rounded-xl border">
        {modules.map((m) => {
          const activities = [...(m.assignments ?? [])].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
          const isOpen = open === m.id;
          return (
            <div key={m.id} className="p-3">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                <button type="button" className="flex items-center gap-2 min-w-0 text-left" onClick={() => setOpen(isOpen ? null : m.id)}>
                  {isOpen ? <ChevronDown className="w-4 h-4 shrink-0" /> : <ChevronRight className="w-4 h-4 shrink-0" />}
                  <span className="font-medium text-sm truncate">{m.order_index}. {m.title}</span>
                  {m.retired_at && (
                    <span className="shrink-0 rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                      Retired {new Date(m.retired_at).toLocaleDateString()}
                    </span>
                  )}
                </button>
                <Button size="sm" variant="outline" disabled={mutation.isPending} onClick={() => toggle("module", m.id, m.title, !m.retired_at)}>
                  {m.retired_at ? "Restore module" : "Retire module"}
                </Button>
              </div>
              {isOpen && (
                <div className="mt-2 ml-6 space-y-2">
                  {activities.map((a) => (
                    <div key={a.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-sm">
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="truncate">{a.title}</span>
                        {a.retired_at && (
                          <span className="shrink-0 rounded-full border px-2 py-0.5 text-xs text-muted-foreground">Retired</span>
                        )}
                      </div>
                      <Button size="sm" variant="ghost" disabled={mutation.isPending} onClick={() => toggle("activity", a.id, a.title, !a.retired_at)}>
                        {a.retired_at ? "Restore" : "Retire"}
                      </Button>
                    </div>
                  ))}
                  {activities.length === 0 && <div className="text-sm text-muted-foreground">No activities.</div>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
