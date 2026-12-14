ALTER TABLE public.modules ADD COLUMN retired_at timestamptz;
ALTER TABLE public.assignments ADD COLUMN retired_at timestamptz;

ALTER TABLE public.submissions
  ADD COLUMN cohort text,
  ADD COLUMN module_title text,
  ADD COLUMN module_order integer,
  ADD COLUMN assignment_title text,
  ADD COLUMN assignment_platform text,
  ADD COLUMN points_possible integer;

-- Backfill the permanent stamp on every existing submission.
UPDATE public.submissions s SET
  module_title = m.title,
  module_order = m.order_index,
  assignment_title = a.title,
  assignment_platform = a.platform,
  points_possible = a.points,
  cohort = COALESCE(
    (SELECT c.name FROM public.classes c WHERE c.id = s.class_id),
    (SELECT c.name FROM public.class_members cm JOIN public.classes c ON c.id = cm.class_id
      WHERE cm.student_id = s.student_id ORDER BY cm.joined_at DESC LIMIT 1),
    'Unassigned')
FROM public.assignments a JOIN public.modules m ON m.id = a.module_id
WHERE a.id = s.assignment_id;

CREATE INDEX submissions_cohort_module_idx ON public.submissions (cohort, module_title);

-- Stamp new submissions; keep the stamp frozen afterwards.
CREATE OR REPLACE FUNCTION public.tg_stamp_submission_archive()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  a record;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF auth.uid() IS NOT NULL THEN
      NEW.cohort := OLD.cohort;
      NEW.module_title := OLD.module_title;
      NEW.module_order := OLD.module_order;
      NEW.assignment_title := OLD.assignment_title;
      NEW.assignment_platform := OLD.assignment_platform;
      NEW.points_possible := OLD.points_possible;
    END IF;
    RETURN NEW;
  END IF;

  SELECT x.title AS a_title, x.platform AS a_platform, x.points AS a_points, x.retired_at AS a_retired,
         m.title AS m_title, m.order_index AS m_order, m.retired_at AS m_retired
    INTO a
    FROM public.assignments x JOIN public.modules m ON m.id = x.module_id
   WHERE x.id = NEW.assignment_id;

  IF (a.a_retired IS NOT NULL OR a.m_retired IS NOT NULL)
     AND auth.uid() IS NOT NULL AND NOT private.is_staff(auth.uid()) THEN
    RAISE EXCEPTION 'This activity has been retired and is no longer open for new submissions.';
  END IF;

  NEW.module_title := a.m_title;
  NEW.module_order := a.m_order;
  NEW.assignment_title := a.a_title;
  NEW.assignment_platform := a.a_platform;
  NEW.points_possible := a.a_points;
  NEW.cohort := COALESCE(
    (SELECT c.name FROM public.classes c WHERE c.id = NEW.class_id),
    (SELECT c.name FROM public.class_members cm JOIN public.classes c ON c.id = cm.class_id
      WHERE cm.student_id = NEW.student_id ORDER BY cm.joined_at DESC LIMIT 1),
    'Unassigned');
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.tg_stamp_submission_archive() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER submissions_stamp_archive BEFORE INSERT OR UPDATE ON public.submissions
  FOR EACH ROW EXECUTE FUNCTION public.tg_stamp_submission_archive();

-- Modules and activities with student work can never be deleted, only retired.
CREATE OR REPLACE FUNCTION public.tg_block_delete_with_student_work()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_TABLE_NAME = 'assignments' THEN
    IF EXISTS (SELECT 1 FROM public.submissions WHERE assignment_id = OLD.id)
       OR EXISTS (SELECT 1 FROM public.assignment_progress WHERE assignment_id = OLD.id) THEN
      RAISE EXCEPTION 'This activity has student work and cannot be deleted. Retire it instead.';
    END IF;
  ELSE
    IF EXISTS (SELECT 1 FROM public.assignments x WHERE x.module_id = OLD.id AND (
         EXISTS (SELECT 1 FROM public.submissions s WHERE s.assignment_id = x.id)
         OR EXISTS (SELECT 1 FROM public.assignment_progress p WHERE p.assignment_id = x.id))) THEN
      RAISE EXCEPTION 'This module has student work and cannot be deleted. Retire it instead.';
    END IF;
  END IF;
  RETURN OLD;
END $$;
REVOKE EXECUTE ON FUNCTION public.tg_block_delete_with_student_work() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER assignments_block_delete BEFORE DELETE ON public.assignments
  FOR EACH ROW EXECUTE FUNCTION public.tg_block_delete_with_student_work();
CREATE TRIGGER modules_block_delete BEFORE DELETE ON public.modules
  FOR EACH ROW EXECUTE FUNCTION public.tg_block_delete_with_student_work();

-- Summary for the admin archive page (respects the caller's existing access).
CREATE VIEW public.submission_archive_groups WITH (security_invoker = true) AS
SELECT s.cohort, s.module_order, s.module_title,
       bool_or(m.retired_at IS NOT NULL) AS module_retired,
       count(*)::int AS submission_count,
       count(DISTINCT s.student_id)::int AS student_count
FROM public.submissions s
LEFT JOIN public.assignments a ON a.id = s.assignment_id
LEFT JOIN public.modules m ON m.id = a.module_id
WHERE s.status <> 'draft'
GROUP BY s.cohort, s.module_order, s.module_title;
GRANT SELECT ON public.submission_archive_groups TO authenticated, service_role;