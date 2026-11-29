-- =====================================================================
-- Career Coach: new accounts start with email reminders OFF
-- Run AFTER 09. Safe to re-run (changes a column default, no data touched).
-- Where: Supabase dashboard -> SQL Editor -> New query -> paste all -> Run
-- Already applied to the live project on 29 Nov 2026.
--
-- Why: daily-reminders and weekly-digest stay switched off until the team
-- agrees a start date. With the old default (true, from n8n/07), every new
-- signup would start getting both emails the moment we switch them on.
-- handle_new_user() doesn't set email_reminders and the website only
-- writes it when a student clicks the Email reminders switch, so the
-- column default decides it for every new account.
-- Students can still turn reminders on themselves from the Dashboard or
-- the Tracker.
-- =====================================================================

alter table public.profiles alter column email_reminders set default false;

comment on column public.profiles.email_reminders is
  'Default false until the team agrees a start date for reminders and the weekly digest (changed 29 Nov 2026).';

-- ON THE START DATE (do not run before then):
-- 1) New signups get reminders on by default again:
--    alter table public.profiles alter column email_reminders set default true;
-- 2) Optional: switch on everyone who signed up while the default was off.
--    Only if the team wants existing users opted in, rather than asking
--    them to turn it on themselves:
--    update public.profiles set email_reminders = true where email_reminders = false;
