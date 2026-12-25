-- Picture limits per person, plans, and requests to upgrade. Everything here can be edited in Supabase's table
-- editor and takes effect straight away. Only the server reads or writes it: people never see these tables.

create table public.plans (
  id text primary key check (id ~ '^[a-z0-9-]{1,30}$'),
  name text not null check (char_length(name) between 1 and 40),
  look_limit int not null check (look_limit between 0 and 1000),        -- model pictures in any 24 hours
  price_text text not null default '' check (char_length(price_text) <= 60),   -- exactly what people are shown
  about text not null default '' check (char_length(about) <= 160),
  position int not null default 0,
  active boolean not null default true
);
insert into public.plans (id, name, look_limit, price_text, about, position) values
  ('standard', 'Standard plan', 5, 'Free', '', 0),
  ('upgrade', 'Upgrade plan', 10, 'Around ₹299', 'A higher daily limit', 1);

-- Nobody needs a row here: without one, a person is on the standard plan.
-- look_limit, when filled in, wins over the plan. That is how one account gets a limit of its own.
create table public.user_limits (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan_id text not null default 'standard' references public.plans (id) on update cascade,
  look_limit int check (look_limit between 0 and 1000),
  updated_at timestamptz not null default now()
);

create table public.upgrade_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null default '',
  email text not null,
  current_plan text not null,
  current_limit int not null,
  used int not null,
  requested_plan text not null references public.plans (id) on update cascade,
  status text not null default 'new' check (status in ('new', 'contacted', 'upgraded', 'declined')),
  emailed_at timestamptz,                                                -- empty until the notice has reached the owner
  created_at timestamptz not null default now()
);
create unique index one_open_request on public.upgrade_requests (user_id) where status = 'new';

do $$
declare t text;
begin
  foreach t in array array['plans', 'user_limits', 'upgrade_requests'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- A picture counts once it has worked. 'running' holds a place while it is being made, so opening ten tabs
-- can't slip past the limit; a place left behind by a crash is freed after five minutes.
alter table public.ai_usage add column status text not null default 'done' check (status in ('running', 'done', 'failed'));
create index on public.ai_usage (user_id, kind, created_at);

create function public.look_quota(p_user uuid) returns jsonb
language sql stable set search_path = '' as $$
  with plan as (
    select p.id, p.name, coalesce(u.look_limit, p.look_limit) as most
    from (select 1) one
    left join public.user_limits u on u.user_id = p_user
    join public.plans p on p.id = coalesce(u.plan_id, 'standard')
  ), made as (
    select created_at from public.ai_usage
    where user_id = p_user and kind = 'look' and created_at > now() - interval '24 hours'
      and (status = 'done' or (status = 'running' and created_at > now() - interval '5 minutes'))
  )
  select jsonb_build_object('plan', plan.id, 'plan_name', plan.name, 'limit', plan.most, 'used', (select count(*) from made),
    -- When the next picture can be made: once enough of the older ones have passed 24 hours.
    'next_at', case when plan.most > 0 and (select count(*) from made) >= plan.most then
      (select created_at + interval '24 hours' from made order by created_at desc offset plan.most - 1 limit 1) end)
  from plan
$$;

-- Holds a place for one picture, or says why not: 'limit', 'failing' or 'total'.
create function public.claim_look(p_user uuid, p_total_limit int) returns jsonb
language plpgsql set search_path = '' as $$
declare quota jsonb; since timestamptz := now() - interval '24 hours'; new_id bigint;
begin
  perform pg_advisory_xact_lock(7420261225);
  quota := public.look_quota(p_user);
  if (quota->>'used')::int >= (quota->>'limit')::int then return jsonb_build_object('refused', 'limit', 'quota', quota); end if;
  -- Failures are free for the person, but endless failing tries would still cost the owner money.
  if (select count(*) from public.ai_usage where user_id = p_user and kind = 'look' and status = 'failed' and created_at > since) >= 20 then
    return jsonb_build_object('refused', 'failing', 'quota', quota);
  end if;
  if (select count(*) from public.ai_usage where kind = 'look' and status <> 'failed' and created_at > since) >= p_total_limit then
    return jsonb_build_object('refused', 'total', 'quota', quota);
  end if;
  insert into public.ai_usage (user_id, kind, status) values (p_user, 'look', 'running') returning id into new_id;
  return jsonb_build_object('id', new_id, 'quota', quota);
end $$;

revoke execute on function public.look_quota(uuid), public.claim_look(uuid, int) from public, anon, authenticated;
grant execute on function public.look_quota(uuid), public.claim_look(uuid, int) to service_role;
