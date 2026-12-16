-- Leave existing rows and generated artifacts intact. New writers use a session-scoped
-- transaction and compare the revision they read before doing work or calling a model.
ALTER TABLE public.revenue_streamer_sessions
  ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.save_revenue_streamer_exercise(
  p_session_id uuid, p_revision integer, p_fields jsonb,
  p_streams jsonb DEFAULT '[]', p_remove uuid[] DEFAULT '{}', p_archive boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE
  uid uuid := auth.uid();
  current_session public.revenue_streamer_sessions;
  next_session public.revenue_streamer_sessions;
  current_stream public.revenue_streamer_streams;
  next_stream public.revenue_streamer_streams;
  item jsonb;
  sid uuid;
BEGIN
  SELECT * INTO current_session FROM public.revenue_streamer_sessions
    WHERE id = p_session_id AND user_id = uid FOR UPDATE;
  IF NOT FOUND THEN RAISE SQLSTATE 'PT404' USING MESSAGE = 'Session not found'; END IF;
  IF current_session.revision IS DISTINCT FROM p_revision THEN
    RAISE SQLSTATE 'PT409' USING MESSAGE = 'This session changed. Reload it and try again.';
  END IF;

  -- Resolve all new IDs before applying parent links; no delete/reinsert of existing rows.
  FOR item IN SELECT value FROM jsonb_array_elements(p_streams) LOOP
    sid := (item->>'id')::uuid;
    IF sid = ANY(p_remove) THEN RAISE SQLSTATE 'PT400' USING MESSAGE = 'Cannot update a removed stream'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.revenue_streamer_streams
      WHERE id = sid AND user_id = uid AND session_id = p_session_id) THEN
      IF NULLIF(item->>'title', '') IS NULL THEN
        RAISE SQLSTATE 'PT400' USING MESSAGE = 'Invalid stream';
      END IF;
      INSERT INTO public.revenue_streamer_streams(id, user_id, session_id, title)
        VALUES (sid, uid, p_session_id, item->>'title') ON CONFLICT (id) DO NOTHING;
      IF NOT FOUND THEN RAISE SQLSTATE 'PT400' USING MESSAGE = 'Invalid stream'; END IF;
    END IF;
  END LOOP;

  FOR item IN SELECT value FROM jsonb_array_elements(p_streams) LOOP
    sid := (item->>'id')::uuid;
    SELECT * INTO current_stream FROM public.revenue_streamer_streams
      WHERE id = sid AND user_id = uid AND session_id = p_session_id;
    next_stream := jsonb_populate_record(current_stream, item);
    IF next_stream.parent_stream_id IS NOT NULL AND (
      next_stream.parent_stream_id = sid OR next_stream.parent_stream_id = ANY(p_remove)
      OR NOT EXISTS (SELECT 1 FROM public.revenue_streamer_streams
        WHERE id = next_stream.parent_stream_id AND user_id = uid AND session_id = p_session_id)
    ) THEN RAISE SQLSTATE 'PT400' USING MESSAGE = 'Invalid parent stream'; END IF;

    UPDATE public.revenue_streamer_streams SET
      title = next_stream.title, description = next_stream.description, kind = next_stream.kind,
      source = next_stream.source, parent_stream_id = next_stream.parent_stream_id,
      difficulty = next_stream.difficulty, probability = next_stream.probability,
      value_score = next_stream.value_score, estimated_months = next_stream.estimated_months,
      estimated_monthly_revenue_usd = next_stream.estimated_monthly_revenue_usd,
      rationale = next_stream.rationale, selected = next_stream.selected,
      included_in_plan = next_stream.included_in_plan, sort_order = next_stream.sort_order,
      action_plan = next_stream.action_plan
    WHERE id = sid AND user_id = uid AND session_id = p_session_id;
  END LOOP;

  DELETE FROM public.revenue_streamer_streams
    WHERE session_id = p_session_id AND user_id = uid AND id = ANY(p_remove);

  IF EXISTS (
    WITH RECURSIVE tree(id, path, cycle) AS (
      SELECT id, ARRAY[id], false FROM public.revenue_streamer_streams
        WHERE session_id = p_session_id AND user_id = uid
      UNION ALL
      SELECT parent.id, tree.path || parent.id, parent.id = ANY(tree.path)
      FROM tree JOIN public.revenue_streamer_streams child ON child.id = tree.id
      JOIN public.revenue_streamer_streams parent ON parent.id = child.parent_stream_id
      WHERE NOT tree.cycle AND parent.session_id = p_session_id AND parent.user_id = uid
    ) SELECT 1 FROM tree WHERE cycle
  ) THEN RAISE SQLSTATE 'PT400' USING MESSAGE = 'Parent streams cannot form a cycle'; END IF;

  SELECT * INTO current_session FROM public.revenue_streamer_sessions WHERE id = p_session_id;
  next_session := jsonb_populate_record(current_session, p_fields);
  IF next_session.recommended_stream_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.revenue_streamer_streams WHERE id = next_session.recommended_stream_id
      AND user_id = uid AND session_id = p_session_id
  ) THEN RAISE SQLSTATE 'PT400' USING MESSAGE = 'Invalid recommended stream'; END IF;

  IF p_fields ? 'roadmap' THEN
    UPDATE public.revenue_streamer_streams s SET
      gantt_start_week = seg.start_week, gantt_duration_weeks = seg.duration_weeks
    FROM (
      SELECT st.id, r.start_week, r.duration_weeks
      FROM public.revenue_streamer_streams st
      LEFT JOIN jsonb_to_recordset(COALESCE(next_session.roadmap->'segments', '[]'))
        AS r(stream_id uuid, start_week integer, duration_weeks integer) ON r.stream_id = st.id
      WHERE st.session_id = p_session_id AND st.user_id = uid
    ) seg WHERE s.id = seg.id;
  END IF;

  UPDATE public.revenue_streamer_sessions SET
    status = next_session.status, stream_text = next_session.stream_text,
    goal_revenue_usd = next_session.goal_revenue_usd, goal_months = next_session.goal_months,
    recommended_stream_id = next_session.recommended_stream_id, roadmap = next_session.roadmap,
    detailed_plan = next_session.detailed_plan, context_snapshot = next_session.context_snapshot,
    completed_at = CASE WHEN p_archive THEN now() ELSE next_session.completed_at END,
    minutes_spent = next_session.minutes_spent, revision = revision + 1
  WHERE id = p_session_id AND user_id = uid RETURNING * INTO next_session;

  IF p_archive THEN
    INSERT INTO public.revenue_streamer_sessions(user_id) VALUES (uid) RETURNING * INTO next_session;
  END IF;
  RETURN jsonb_build_object('session', to_jsonb(next_session), 'streams', COALESCE((
    SELECT jsonb_agg(to_jsonb(s) ORDER BY s.sort_order, s.id) FROM public.revenue_streamer_streams s
      WHERE s.session_id = next_session.id AND s.user_id = uid
  ), '[]'));
END;
$$;

CREATE OR REPLACE FUNCTION public.commit_revenue_streamer_exercise(
  p_session_id uuid, p_revision integer, p_create_goal boolean
) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE
  uid uuid := auth.uid();
  today date := (now() AT TIME ZONE 'UTC')::date;
  week_start_date date := today - extract(dow FROM today)::integer;
  dashboard_week_id uuid;
  sess public.revenue_streamer_sessions;
  stream public.revenue_streamer_streams;
  project_id uuid;
  revenue_goal_id uuid;
  num_goals integer := 0;
  num_projects integer := 0;
  num_tasks integer := 0;
  added_tasks integer;
  num_included integer := 0;
  summary jsonb;
  project_sort integer;
  task_sort integer;
BEGIN
  SELECT * INTO sess FROM public.revenue_streamer_sessions
    WHERE id = p_session_id AND user_id = uid FOR UPDATE;
  IF NOT FOUND THEN RAISE SQLSTATE 'PT404' USING MESSAGE = 'Session not found'; END IF;
  IF sess.plan_committed_at IS NOT NULL THEN
    RETURN jsonb_build_object('session', to_jsonb(sess), 'valueSummary', sess.value_summary,
      'goalsCreated', 0, 'projectsCreated', 0, 'tasksCreated', 0, 'alreadyCommitted', true,
      'streams', COALESCE((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.sort_order, s.id)
        FROM public.revenue_streamer_streams s WHERE s.session_id = p_session_id AND s.user_id = uid), '[]'));
  END IF;
  IF sess.revision IS DISTINCT FROM p_revision THEN
    RAISE SQLSTATE 'PT409' USING MESSAGE = 'This session changed. Reload it and try again.';
  END IF;
  IF sess.detailed_plan->>'input_hash' IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.revenue_streamer_streams WHERE session_id = p_session_id AND user_id = uid AND included_in_plan
  ) OR EXISTS (
    SELECT 1 FROM jsonb_array_elements(sess.detailed_plan->'actions') a
    WHERE NOT EXISTS (SELECT 1 FROM public.revenue_streamer_streams WHERE session_id = p_session_id
      AND user_id = uid AND included_in_plan AND id = (a->>'stream_id')::uuid)
  ) THEN RAISE SQLSTATE 'PT409' USING MESSAGE = 'Generate a current detailed plan first'; END IF;

  SELECT id INTO dashboard_week_id FROM public.weeks
    WHERE week_start <= today AND week_end >= today ORDER BY week_start DESC LIMIT 1;
  IF dashboard_week_id IS NULL THEN
    INSERT INTO public.weeks(week_start, week_end) VALUES (week_start_date, week_start_date + 6)
      ON CONFLICT DO NOTHING RETURNING id INTO dashboard_week_id;
    IF dashboard_week_id IS NULL THEN
      SELECT id INTO dashboard_week_id FROM public.weeks
        WHERE week_start <= today AND week_end >= today ORDER BY week_start DESC LIMIT 1;
    END IF;
    IF dashboard_week_id IS NULL THEN RAISE EXCEPTION 'Failed to get current week'; END IF;
  END IF;

  -- Reuse dashboard links from legacy partial commits when the linked rows still exist.
  SELECT g.id INTO revenue_goal_id FROM public.revenue_streamer_streams s
    JOIN public.goals g ON g.id = s.created_goal_id AND g.user_id = uid
    WHERE s.session_id = p_session_id AND s.user_id = uid AND s.included_in_plan LIMIT 1;
  IF revenue_goal_id IS NULL AND p_create_goal AND sess.goal_revenue_usd > 0 THEN
    INSERT INTO public.goals(user_id, title, description, goal_type, target_value, target_unit,
      current_value, status, priority_level)
    VALUES (uid, COALESCE(NULLIF(left(sess.detailed_plan->>'title', 255), ''), 'Revenue Streamer goal'),
      left(sess.detailed_plan->>'executive_summary', 2000), 'yearly', sess.goal_revenue_usd, 'USD', 0, 'active', 4)
    RETURNING id INTO revenue_goal_id;
    num_goals := 1;
  END IF;

  SELECT COALESCE(min(project_sort_order) - 1, 0) INTO project_sort FROM public.projects WHERE user_id = uid;
  SELECT COALESCE(max(sort_order), 0) + 1 INTO task_sort FROM public.tasks WHERE user_id = uid;
  FOR stream IN SELECT * FROM public.revenue_streamer_streams
    WHERE session_id = p_session_id AND user_id = uid AND included_in_plan ORDER BY sort_order, id
  LOOP
    num_included := num_included + 1;
    SELECT id INTO project_id FROM public.projects WHERE id = stream.created_project_id AND user_id = uid;
    IF project_id IS NULL THEN
      -- Cast via the actual column type (some installations store priority as an enum).
      INSERT INTO public.projects(user_id, week_id, project_sort_order, title, description, category,
        goal_id, target_points, target_money, current_points, priority)
      SELECT uid, dashboard_week_id, project_sort, left(stream.title, 255),
        left(COALESCE(NULLIF(stream.action_plan->>'summary', ''), stream.description), 3900)
          || CASE WHEN stream.estimated_monthly_revenue_usd > 99999999.99
            THEN E'\n\nMonthly revenue estimate: USD ' || stream.estimated_monthly_revenue_usd ELSE '' END,
        'business_growth', revenue_goal_id, 25,
        CASE WHEN stream.estimated_monthly_revenue_usd <= 99999999.99 THEN stream.estimated_monthly_revenue_usd ELSE 0 END, 0,
        (jsonb_populate_record(NULL::public.projects, jsonb_build_object('priority',
          CASE WHEN stream.value_score >= 8 THEN 'high' WHEN stream.value_score >= 5 THEN 'medium' ELSE 'low' END))).priority
      RETURNING id INTO project_id;
      project_sort := project_sort - 1;
      num_projects := num_projects + 1;
    END IF;
    UPDATE public.revenue_streamer_streams
      SET created_project_id = project_id, created_goal_id = COALESCE(revenue_goal_id, stream.created_goal_id)
      WHERE id = stream.id AND session_id = p_session_id AND user_id = uid;

    INSERT INTO public.tasks(user_id, weekly_goal_id, title, description, category, points_value, money_value, sort_order)
    SELECT uid, project_id, a.title, a.description, 'business_growth', 3, 0,
      task_sort + row_number() OVER (ORDER BY a.due_week, a.title) - 1
    FROM (
      SELECT DISTINCT left(x->>'title', 255) AS title, (x->>'due_week')::integer AS due_week,
        (x->>'description') || E'\n\n(Week ' || (x->>'due_week') || ' · Revenue Streamer)' AS description
      FROM jsonb_array_elements(sess.detailed_plan->'actions') x
      WHERE (x->>'stream_id')::uuid = stream.id
    ) a WHERE NOT EXISTS (
      SELECT 1 FROM public.tasks t WHERE t.user_id = uid AND t.weekly_goal_id = project_id
        AND t.title = a.title AND t.description = a.description
    );
    GET DIAGNOSTICS added_tasks = ROW_COUNT;
    num_tasks := num_tasks + added_tasks;
    task_sort := task_sort + added_tasks;
  END LOOP;

  summary := jsonb_build_object('streams_count', (SELECT count(*) FROM public.revenue_streamer_streams
    WHERE session_id = p_session_id AND user_id = uid), 'selected_count', num_included,
    'goals_created', num_goals, 'projects_created', num_projects, 'tasks_created', num_tasks,
    'minutes_spent', COALESCE(sess.minutes_spent, 0));
  UPDATE public.revenue_streamer_sessions SET status = 'complete', completed_at = now(),
    plan_committed_at = now(), value_summary = summary, revision = revision + 1,
    conclusion = format('Added %s project(s), %s task(s), and %s goal(s) to your dashboard.',
      num_projects, num_tasks, num_goals)
  WHERE id = p_session_id AND user_id = uid RETURNING * INTO sess;
  RETURN jsonb_build_object('session', to_jsonb(sess), 'valueSummary', summary,
    'goalsCreated', num_goals, 'projectsCreated', num_projects, 'tasksCreated', num_tasks,
    'streams', COALESCE((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.sort_order, s.id)
      FROM public.revenue_streamer_streams s WHERE s.session_id = p_session_id AND s.user_id = uid), '[]'));
END;
$$;

REVOKE EXECUTE ON FUNCTION public.save_revenue_streamer_exercise(uuid, integer, jsonb, jsonb, uuid[], boolean) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.commit_revenue_streamer_exercise(uuid, integer, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_revenue_streamer_exercise(uuid, integer, jsonb, jsonb, uuid[], boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.commit_revenue_streamer_exercise(uuid, integer, boolean) TO authenticated;
