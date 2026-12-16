<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Open submitted files through the authenticated read-only download function and shared hook, never by navigating to storage signed URLs; this avoids browser-blocked external navigation while preserving storage access policies and uploads.
- Store student lifecycle stage and its date on class membership; class-management server functions verify the admin role and database triggers guard direct edits so existing submission records remain independent.
- Scope lesson prompt previews through the Markdown renderer's optional platform setting and reuse StepMockup; this preserves stored instruction text and other modules' presentation.
- Never delete modules or activities that have student work: retire them with `retired_at` (database triggers block deletion) and read course lists through `activeModules`; submissions carry their own stamped cohort/module/activity names, which reports and the archive read first, so curriculum edits cannot change past records.
- Calculate dashboard course progress through `courseProgress` using distinct active, published activity IDs on both sides; keep all historical submissions in submission and portfolio totals to avoid inflated progress after retirement.
