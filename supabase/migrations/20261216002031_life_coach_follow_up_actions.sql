CREATE TABLE public.life_coach_follow_up_actions (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  action text NOT NULL CHECK (char_length(btrim(action)) BETWEEN 1 AND 500)
);

ALTER TABLE public.life_coach_follow_up_actions ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.life_coach_follow_up_actions TO authenticated;

CREATE POLICY "Users manage their own Life Coach follow-up"
  ON public.life_coach_follow_up_actions
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
