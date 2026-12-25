-- AI Wardrobe: every row belongs to one user, and only that user can reach it.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 60),
  age int check (age between 13 and 100),
  gender text not null default '' check (char_length(gender) <= 40),
  city text not null default '' check (char_length(city) <= 80),
  colours text[] not null default '{}',
  styles text[] not null default '{}',
  onboarded boolean not null default false,
  missing_piece jsonb,
  created_at timestamptz not null default now()
);

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  path text not null,
  hash text not null,
  name text not null default '',
  width int not null check (width > 0),
  height int not null check (height > 0),
  status text not null default 'uploaded' check (status in ('uploaded', 'analysing', 'done', 'failed')),
  error text,
  started_at timestamptz,
  people jsonb not null default '[]',
  me int,                                   -- which person is the user; 0 = none of them
  created_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, hash),                   -- the same file can't be added twice
  check (path = user_id::text || '/' || id::text || '.jpg')
);

create table public.items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  photo_id uuid not null,
  title text not null check (char_length(title) between 1 and 80),
  description text not null default '' check (char_length(description) <= 800),
  category text not null check (category in
    ('Shirts and Tops', 'Bottoms', 'Jackets', 'Shoes', 'Accessories', 'Ethnic Wear', 'Other')),
  type text not null default '',
  colour text not null default '',
  pattern text not null default '',
  fabric text not null default '',
  season text[] not null default '{}',
  occasion text[] not null default '{}',
  tags text[] not null default '{}',
  box jsonb not null,                       -- where it is in the photo, as fractions 0 to 1
  person_number int,
  waiting boolean not null default false,   -- until the user says which person they are
  partly_hidden boolean not null default false,
  hidden_note text,
  unsure_fields text[] not null default '{}',
  unsure_note text,
  possible_duplicate_of uuid,               -- OpenAI thinks so; the user decides
  duplicate_note text,
  duplicate_of uuid,                        -- the user confirmed
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (photo_id, user_id) references public.photos (id, user_id) on delete cascade,
  foreign key (possible_duplicate_of, user_id) references public.items (id, user_id)
    on delete set null (possible_duplicate_of),
  foreign key (duplicate_of, user_id) references public.items (id, user_id) on delete cascade
);

create table public.outfits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  batch uuid not null,
  kind text not null check (kind in ('plan', 'occasion')),
  request text not null default '' check (char_length(request) <= 500),
  title text not null,
  reason text not null,
  occasion text not null default '',
  item_ids uuid[] not null,
  for_date date,
  saved boolean not null default false,
  feedback text check (feedback in ('up', 'down')),
  feedback_note text check (char_length(feedback_note) <= 300),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.wears (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  outfit_id uuid,
  item_ids uuid[] not null,
  worn_on date not null default current_date,
  foreign key (outfit_id, user_id) references public.outfits (id, user_id) on delete set null (outfit_id),
  unique (user_id, outfit_id, worn_on)
);

create table public.wishlist (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  reason text not null default '' check (char_length(reason) <= 300),
  unique (user_id, name)
);

-- One row per paid OpenAI job. Only the server can see or write it.
create table public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null,                    -- kept after an account is deleted, so limits still hold
  kind text not null check (kind in ('photo', 'suggest')),
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  created_at timestamptz not null default now()
);

create index on public.photos (user_id);
create index on public.items (user_id);
create index on public.items (photo_id);
create index on public.outfits (user_id, created_at desc);
create index on public.wears (user_id, worn_on desc);
create index on public.ai_usage (created_at);

-- Access rules
do $$
declare t text;
begin
  foreach t in array array['photos', 'items', 'outfits', 'wears', 'wishlist'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "own rows" on public.%I for all to authenticated
      using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

alter table public.profiles enable row level security;
create policy "read own profile" on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "edit own profile" on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
revoke all on public.profiles from anon, authenticated;
grant select, update on public.profiles to authenticated;
grant all on public.profiles to service_role;

alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;
grant all on public.ai_usage to service_role;

-- A profile appears as soon as someone signs up.
create function public.new_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end $$;
revoke execute on function public.new_profile() from public, anon, authenticated;
create trigger on_signup after insert on auth.users for each row execute function public.new_profile();

-- Counts a paid job, or refuses it when today's limit is reached. Returns null when refused.
create function public.claim_ai_call(p_user uuid, p_kind text, p_user_limit int, p_total_limit int)
returns bigint language plpgsql set search_path = '' as $$
declare since timestamptz := now() - interval '24 hours'; new_id bigint;
begin
  perform pg_advisory_xact_lock(7420261225);
  if (select count(*) from public.ai_usage where created_at > since and user_id = p_user and kind = p_kind) >= p_user_limit
     or (select count(*) from public.ai_usage where created_at > since) >= p_total_limit then
    return null;
  end if;
  insert into public.ai_usage (user_id, kind) values (p_user, p_kind) returning id into new_id;
  return new_id;
end $$;
revoke execute on function public.claim_ai_call(uuid, text, int, int) from public, anon, authenticated;
grant execute on function public.claim_ai_call(uuid, text, int, int) to service_role;

-- Private photo storage: each user can only use the folder named after their id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wardrobe', 'wardrobe', false, 6291456, array['image/jpeg']);

create policy "read own photos" on storage.objects for select to authenticated
  using (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "add own photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "delete own photos" on storage.objects for delete to authenticated
  using (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = (select auth.uid())::text);
