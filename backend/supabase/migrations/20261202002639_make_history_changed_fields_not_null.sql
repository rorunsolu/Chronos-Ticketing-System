-- D-05: every history entry has changed_fields; actions with nothing to store use {} (D-19)

-- 1. Backfill existing NULLs, otherwise SET NOT NULL fails
UPDATE public.ticket_history
SET changed_fields = '{}'::jsonb
WHERE changed_fields IS NULL;

-- 2. Default to {} so an insert that leaves it out still succeeds
ALTER TABLE public.ticket_history
ALTER COLUMN changed_fields SET DEFAULT '{}'::jsonb;

-- 3. Enforce it from now on
ALTER TABLE public.ticket_history
ALTER COLUMN changed_fields SET NOT NULL;
