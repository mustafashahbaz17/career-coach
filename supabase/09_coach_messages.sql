-- =====================================================================
-- Career Coach: saved coach chats (coach_messages)
-- Run AFTER 08. Safe to re-run (nothing dropped, no data deleted).
-- Where: Supabase dashboard -> SQL Editor -> New query -> paste all -> Run
--
-- Same pattern as vent_messages:
--   - n8n (coach-message workflow, service key) writes both turns after a
--     successful reply: the student's message, then the coach's answer.
--   - Students read and delete only their own messages ("Clear chat").
--   - Students can't insert or edit rows, so the history always matches
--     what the coach actually said.
-- =====================================================================

create table if not exists public.coach_messages (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  role         text not null check (role in ('user','assistant')),
  content      text not null check (length(content) <= 4000),
  suggestions  jsonb not null default '[]'::jsonb,   -- assistant turns: up to 3 follow-up questions
  ai_run_id    uuid references public.ai_runs(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index if not exists coach_messages_user on public.coach_messages (user_id, created_at);

alter table public.coach_messages enable row level security;
drop policy if exists "coach_messages: read own" on public.coach_messages;
create policy "coach_messages: read own" on public.coach_messages
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "coach_messages: delete own" on public.coach_messages;
create policy "coach_messages: delete own" on public.coach_messages
  for delete to authenticated using (user_id = auth.uid());
revoke insert, update on public.coach_messages from authenticated, anon;
