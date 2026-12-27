create table if not exists public.ai_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  action text not null check (action in ('generation', 'transcription')),
  field_keys text[] not null default '{}',
  provider_task_id text unique,
  status text not null default 'starting'
    check (status in ('starting', 'queued', 'running', 'completed', 'failed')),
  result jsonb,
  error_message text,
  refunded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ai_tasks_user_created_idx
  on public.ai_tasks (user_id, created_at desc);

alter table public.ai_tasks enable row level security;
revoke all on table public.ai_tasks from public, anon, authenticated;
grant select, insert, update, delete on table public.ai_tasks to service_role;
