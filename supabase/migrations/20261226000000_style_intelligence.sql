-- Style Intelligence: cleaned-up garment pictures, wardrobe gaps, products being considered, and engine-made outfits.

-- Outfits made by the outfit engine live beside the others, so Save, Like, Wear and the model picture all work on them.
alter table public.outfits drop constraint outfits_kind_check;
alter table public.outfits add constraint outfits_kind_check check (kind in ('plan', 'occasion', 'combo'));
alter table public.outfits add column score int check (score between 0 and 100);
alter table public.outfits add column occasions text[] not null default '{}';

-- The most someone wants to spend on one item, in rupees. Null means any price.
alter table public.profiles add column budget int check (budget between 100 and 1000000);

-- One cleaned-up picture per item. The original photo is never touched: items.photo_id still points to it.
create table public.cutouts (
  item_id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  path text not null,
  width int not null check (width between 1 and 4000),
  height int not null check (height between 1 and 4000),
  clean boolean not null,                    -- false: it couldn't be lifted reliably, so this is a neat crop of the original
  use_original boolean not null default false,
  created_at timestamptz not null default now(),
  foreign key (item_id, user_id) references public.items (id, user_id) on delete cascade,
  check (path = user_id::text || '/item-' || item_id::text)
);

-- The latest wardrobe gap analysis. Numbers are worked out fresh from the wardrobe, so only the ideas are kept.
create table public.gap_reports (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  summary text not null default '',
  strengths text[] not null default '{}',
  gaps jsonb not null default '[]',
  created_at timestamptz not null default now()
);

-- Products someone has checked before buying. These are not wardrobe items.
create table public.products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  url text not null default '' check (char_length(url) <= 2000 and (url = '' or url ~ '^https://')),
  store text not null default '' check (char_length(store) <= 60),
  brand text not null default '' check (char_length(brand) <= 80),
  price int check (price between 0 and 100000000),
  title text not null default '' check (char_length(title) <= 120),
  description text not null default '' check (char_length(description) <= 800),
  category text not null default 'Other' check (category in
    ('Shirts and Tops', 'Bottoms', 'Jackets', 'Shoes', 'Accessories', 'Ethnic Wear', 'Other')),
  type text not null default '', colour text not null default '', pattern text not null default '', fabric text not null default '',
  season text[] not null default '{}', occasion text[] not null default '{}', tags text[] not null default '{}',
  width int not null check (width > 0), height int not null check (height > 0),
  box jsonb not null default '{"x":0,"y":0,"w":1,"h":1}',
  cut_width int, cut_height int, clean boolean,
  advice jsonb,                              -- the written verdict, with the numbers it was based on
  saved boolean not null default false,
  status text not null default 'checked' check (status in ('checked', 'purchased', 'added')),
  created_at timestamptz not null default now()
);
create index on public.products (user_id, created_at desc);
create index on public.cutouts (user_id);

alter table public.wishlist add column url text check (char_length(url) <= 2000 and url ~ '^https://');
alter table public.wishlist add column image_url text check (char_length(image_url) <= 2000 and image_url ~ '^https://');
alter table public.wishlist add column price int check (price between 0 and 100000000);

do $$
declare t text;
begin
  foreach t in array array['cutouts', 'gap_reports', 'products'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "own rows" on public.%I for all to authenticated
      using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- Cleaned-up pictures and product pictures stay apart from the original uploads.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('garments', 'garments', false, 4194304, array['image/webp', 'image/png', 'image/jpeg']);
create policy "read own garments" on storage.objects for select to authenticated
  using (bucket_id = 'garments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "add own garments" on storage.objects for insert to authenticated
  with check (bucket_id = 'garments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "replace own garments" on storage.objects for update to authenticated
  using (bucket_id = 'garments' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'garments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "delete own garments" on storage.objects for delete to authenticated
  using (bucket_id = 'garments' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- New kinds of paid job. Pictures and shop searches are each counted apart from everything else.
alter table public.ai_usage drop constraint ai_usage_kind_check;
alter table public.ai_usage add constraint ai_usage_kind_check check (kind in ('photo', 'suggest', 'look', 'style', 'product', 'shop'));
create or replace function public.claim_ai_call(p_user uuid, p_kind text, p_user_limit int, p_total_limit int)
returns bigint language plpgsql set search_path = '' as $$
declare since timestamptz := now() - interval '24 hours'; new_id bigint;
begin
  perform pg_advisory_xact_lock(7420261225);
  if (select count(*) from public.ai_usage where created_at > since and user_id = p_user and kind = p_kind) >= p_user_limit
     or (select count(*) from public.ai_usage where created_at > since
           and case when p_kind in ('look', 'shop') then kind = p_kind else kind not in ('look', 'shop') end) >= p_total_limit then
    return null;
  end if;
  insert into public.ai_usage (user_id, kind) values (p_user, p_kind) returning id into new_id;
  return new_id;
end $$;
