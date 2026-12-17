-- 24_log_client_failure.sql
-- Log a failure the website saw but n8n never could: the workflow is switched off, n8n is down,
-- the request timed out, or the reply wasn't valid. n8n logs its own failures into ai_runs, but when
-- a workflow never starts nothing is written, so Admin → Failures stayed empty (test T40, brief A9).
--
-- Students still cannot insert into ai_runs directly. This function is the only way in, and it:
--   - only works for a signed-in student, and always logs under their own user id
--   - only writes status 'failed' (failed runs never count toward the monthly allowance:
--     monthly_usage counts status = 'success' only)
--   - accepts only a workflow name made of lower-case letters, digits and dashes
--   - keeps the message short and caps each student at 30 of these logs an hour (spam guard)
-- Safe to run more than once.

create or replace function public.log_client_failure(p_workflow text, p_error_message text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_workflow is null or p_workflow !~ '^[a-z0-9-]{2,40}$' then
    raise exception 'bad workflow name' using errcode = '22023';
  end if;
  if (select count(*) from public.ai_runs
        where user_id = uid and model = 'website' and created_at > now() - interval '1 hour') >= 30 then
    return; -- quietly stop logging; the student still sees the polite message
  end if;
  insert into public.ai_runs (user_id, workflow, model, status, error_code, error_message)
  values (uid, p_workflow, 'website', 'failed', 'ai_unavailable',
          left(coalesce(p_error_message, 'The website could not reach this workflow.'), 300));
end;
$$;

revoke all on function public.log_client_failure(text, text) from public, anon;
grant execute on function public.log_client_failure(text, text) to authenticated;
