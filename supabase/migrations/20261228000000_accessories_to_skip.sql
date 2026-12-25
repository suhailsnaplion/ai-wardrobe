-- Accessories someone doesn't want in their outfits: [{ "what": "Rings", "styles": [] }]. No styles means never.
alter table public.profiles add column avoid jsonb not null default '[]'
  check (jsonb_typeof(avoid) = 'array' and char_length(avoid::text) <= 4000);
