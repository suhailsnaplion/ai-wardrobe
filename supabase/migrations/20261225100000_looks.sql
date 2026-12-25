-- Pictures of an outfit on a dummy model. The file is <user id>/look-<outfit id>.jpg in the private bucket.
-- look_items records what the model is wearing, so a swapped item makes the old picture out of date.
alter table public.outfits add column look_items uuid[];

alter table public.ai_usage drop constraint ai_usage_kind_check;
alter table public.ai_usage add constraint ai_usage_kind_check check (kind in ('photo', 'suggest', 'look'));

-- Pictures cost far more than reading text, so their overall limit counts only pictures.
create or replace function public.claim_ai_call(p_user uuid, p_kind text, p_user_limit int, p_total_limit int)
returns bigint language plpgsql set search_path = '' as $$
declare since timestamptz := now() - interval '24 hours'; new_id bigint;
begin
  perform pg_advisory_xact_lock(7420261225);
  if (select count(*) from public.ai_usage where created_at > since and user_id = p_user and kind = p_kind) >= p_user_limit
     or (select count(*) from public.ai_usage where created_at > since and (kind = 'look') = (p_kind = 'look')) >= p_total_limit then
    return null;
  end if;
  insert into public.ai_usage (user_id, kind) values (p_user, p_kind) returning id into new_id;
  return new_id;
end $$;
