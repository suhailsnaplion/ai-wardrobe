-- Optional, and only used to shape the dummy model in outfit pictures.
alter table public.profiles add column height_cm int check (height_cm between 120 and 220);
alter table public.profiles add column build text not null default '' check (char_length(build) <= 40);
