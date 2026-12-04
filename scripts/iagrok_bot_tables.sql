-- Grok Bot (/iagrok): configuração/estado por cliente e log de entradas/saídas (já aplicado em produção).
create table if not exists public.iagrok_bots (
  user_id uuid primary key references auth.users(id) on delete cascade,
  running boolean not null default false,
  settings jsonb not null default '{}'::jsonb,
  stats jsonb not null default '{}'::jsonb,
  started_at timestamptz,
  last_tick_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.iagrok_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('open','close','info','error')),
  is_demo boolean not null default true,
  symbol text,
  side text,
  price numeric,
  qty numeric,
  pnl numeric,
  position_id uuid,
  message text,
  created_at timestamptz not null default now()
);
create index if not exists iagrok_events_user_time on public.iagrok_events (user_id, created_at desc);
create index if not exists iagrok_events_position on public.iagrok_events (position_id) where position_id is not null;
create index if not exists iagrok_bots_running on public.iagrok_bots (running, last_tick_at) where running;

alter table public.iagrok_bots enable row level security;
alter table public.iagrok_events enable row level security;
drop policy if exists iagrok_bots_select_own on public.iagrok_bots;
create policy iagrok_bots_select_own on public.iagrok_bots for select using (auth.uid() = user_id);
drop policy if exists iagrok_events_select_own on public.iagrok_events;
create policy iagrok_events_select_own on public.iagrok_events for select using (auth.uid() = user_id);
revoke insert, update, delete on public.iagrok_bots, public.iagrok_events from anon, authenticated;
