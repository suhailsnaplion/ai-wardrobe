-- Everyone who has already finished setting up has seen outfits, so the "first look" button is only for new people.
alter table public.profiles add column first_look_seen boolean not null default false;
update public.profiles set first_look_seen = onboarded;

alter table public.outfits add column look_started timestamptz;       -- a model picture is being made since then
alter table public.outfits add column revised_at timestamptz;         -- changed because of what its owner asked for
alter table public.outfits add column wear text not null default '' check (char_length(wear) <= 300);   -- how to wear it, for the picture

-- What people said about outfits. Every later suggestion and picture reads the latest of these.
create table public.outfit_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  outfit_id uuid,
  kind text not null default 'skip' check (kind in ('skip', 'change', 'picture')),
  item_ids uuid[] not null default '{}',            -- the outfit as it was
  replaced uuid[] not null default '{}',            -- pieces they wanted swapped
  revised_ids uuid[],                               -- what we suggested instead
  reasons text[] not null default '{}' check (char_length(array_to_string(reasons, '')) <= 600),
  note text not null default '' check (char_length(note) <= 400),
  learned text[] not null default '{}' check (char_length(array_to_string(learned, '')) <= 600),
  created_at timestamptz not null default now(),
  foreign key (outfit_id, user_id) references public.outfits (id, user_id) on delete set null (outfit_id)
);
create index on public.outfit_feedback (user_id, created_at desc);
create index on public.outfit_feedback (outfit_id, user_id);
alter table public.outfit_feedback enable row level security;
create policy "own rows" on public.outfit_feedback for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.outfit_feedback from anon, authenticated;
grant select, insert, update, delete on public.outfit_feedback to authenticated;
grant all on public.outfit_feedback to service_role;
