import { useMemo, useState } from "react";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/archive")({
  head: () => ({
    meta: [
      { title: "Submission archive — Tech Pathways Academy" },
      { name: "description", content: "Every student submission, kept by cohort and module, including retired modules." },
      { property: "og:title", content: "Submission archive — Tech Pathways Academy" },
      { property: "og:description", content: "Every student submission, kept by cohort and module, including retired modules." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", data.user.id);
    if (!(roles ?? []).some((r) => r.role === "admin")) throw redirect({ to: "/unauthorized" });
  },
  component: ArchivePage,
});

const PAGE = 500;

function ArchivePage() {
  const [cohort, setCohort] = useState<string | null>(null);
  const [moduleTitle, setModuleTitle] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const { data: groups = [], isLoading } = useQuery({
    queryKey: ["archiveGroups"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("submission_archive_groups")
        .select("*")
        .order("cohort")
        .order("module_order");
      if (error) throw error;
      return data ?? [];
    },
  });

  const cohorts = useMemo(() => [...new Set(groups.map((g) => g.cohort ?? "Unassigned"))], [groups]);
  const activeCohort = cohort ?? cohorts[0] ?? null;
  const cohortGroups = groups.filter((g) => (g.cohort ?? "Unassigned") === activeCohort);

  const { data: rows = [], isFetching } = useQuery({
    queryKey: ["archiveRows", activeCohort, moduleTitle],
    enabled: !!activeCohort && !!moduleTitle,
    queryFn: async () => {
      const all: any[] = [];
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await supabase
          .from("submissions")
          .select("id, student_id, status, score, points_possible, assignment_title, submitted_at")
          .eq("cohort", activeCohort!)
          .eq("module_title", moduleTitle!)
          .neq("status", "draft")
          .order("assignment_title")
          .order("submitted_at")
          .order("id")
          .range(from, from + PAGE - 1);
        if (error) throw error;
        all.push(...(data ?? []));
        if (!data || data.length < PAGE) break;
      }
      const ids = [...new Set(all.map((r) => r.student_id))];
      const people = new Map<string, any>();
      for (let i = 0; i < ids.length; i += 200) {
        const { data, error } = await supabase.from("profiles").select("id, display_name, email").in("id", ids.slice(i, i + 200));
        if (error) throw error;
        for (const p of data ?? []) people.set(p.id, p);
      }
      return all.map((r) => ({ ...r, profile: people.get(r.student_id) ?? null }));
    },
  });

  const q = search.trim().toLowerCase();
  const shown = q
    ? rows.filter((r: any) => `${r.profile?.display_name ?? ""} ${r.profile?.email ?? ""}`.toLowerCase().includes(q))
    : rows;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <Link to="/admin" className="text-sm text-primary hover:underline">← Back to admin</Link>
      <h1 className="mt-3 text-3xl font-display font-semibold">Submission archive</h1>
      <p className="text-muted-foreground mt-1 max-w-3xl text-sm">
        Every submission stays here under the cohort and module it was submitted for — including modules that have since
        been retired or renamed.
      </p>

      <div className="mt-6 flex gap-2 flex-wrap text-sm">
        {cohorts.map((c) => (
          <button
            key={c}
            className={`px-3 py-1.5 rounded-full border ${c === activeCohort ? "bg-primary text-primary-foreground border-primary" : "hover:bg-muted"}`}
            onClick={() => { setCohort(c); setModuleTitle(null); }}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="mt-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {cohortGroups.map((g) => (
          <button
            key={`${g.module_order}-${g.module_title}`}
            className={`rounded-2xl border bg-card p-4 text-left transition hover:border-primary/40 ${g.module_title === moduleTitle ? "border-primary" : ""}`}
            onClick={() => setModuleTitle(g.module_title)}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs uppercase tracking-wider text-muted-foreground">Module {g.module_order}</span>
              {g.module_retired && <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">Retired</span>}
            </div>
            <div className="mt-1 font-display font-semibold">{g.module_title}</div>
            <div className="mt-2 text-xs text-muted-foreground">
              {g.submission_count} submissions · {g.student_count} students
            </div>
          </button>
        ))}
        {!isLoading && cohortGroups.length === 0 && (
          <div className="col-span-full rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">
            No submissions yet.
          </div>
        )}
      </div>

      {moduleTitle && (
        <section className="mt-8">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <h2 className="text-xl font-display font-semibold">{activeCohort} · {moduleTitle}</h2>
            <Input className="max-w-xs" placeholder="Search by student name or email" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="mt-3 rounded-2xl border bg-card divide-y">
            {shown.map((r: any) => (
              <div key={r.id} className="p-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-sm">
                <div className="min-w-0">
                  <div className="font-medium truncate">{r.profile?.display_name ?? "Student"}</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {r.assignment_title} · {String(r.status).replace("_", " ")}
                    {r.score != null && ` · ${r.score}/${r.points_possible}`} · {new Date(r.submitted_at).toLocaleDateString()}
                  </div>
                </div>
                <Link to="/submissions/$id" params={{ id: r.id }} className="text-primary hover:underline shrink-0">Open →</Link>
              </div>
            ))}
            {shown.length === 0 && (
              <div className="p-6 text-center text-sm text-muted-foreground">{isFetching ? "Loading…" : "No submissions found."}</div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
