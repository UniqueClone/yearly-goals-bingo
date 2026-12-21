-- Ask new users for their name after they create an account.
--
-- name_set_at is null until the user has chosen their display name, either by
-- signing up with one in their auth metadata or by saving it in the app. While
-- it is null the app sends them to /welcome.

alter table bingo.profiles add column name_set_at timestamptz;

-- Existing profiles: treat a name that isn't just the email prefix as chosen.
update bingo.profiles p
   set name_set_at = p.created_at
  from auth.users u
 where u.id = p.id
   and p.display_name is distinct from nullif(split_part(u.email, '@', 1), '');

create or replace function bingo.ensure_profile(p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_chosen text;
  v_email text;
begin
  if exists (select 1 from bingo.profiles where id = p_user_id) then
    return;
  end if;
  select left(coalesce(
           nullif(trim(raw_user_meta_data ->> 'display_name'), ''),
           nullif(trim(raw_user_meta_data ->> 'full_name'), ''),
           nullif(trim(raw_user_meta_data ->> 'name'), '')), 50),
         email
    into v_chosen, v_email
    from auth.users where id = p_user_id;
  if not found then
    perform bingo.fail('not_found', 'User not found.');
  end if;
  insert into bingo.profiles (id, display_name, name_set_at)
  values (
    p_user_id,
    coalesce(v_chosen, left(nullif(split_part(v_email, '@', 1), ''), 50), 'Player'),
    case when v_chosen is not null then now() end
  )
  on conflict (id) do nothing;
  perform bingo.grant_launch_pass(p_user_id);
end $$;

create or replace function bingo.update_profile(p_display_name text) returns bingo.profiles
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := bingo.require_user();
  v_name text := trim(p_display_name);
  v_profile bingo.profiles;
begin
  if v_name is null or char_length(v_name) not between 1 and 50 then
    perform bingo.fail('invalid_input', 'Name must be 1 to 50 characters.');
  end if;
  perform bingo.ensure_profile(v_uid);
  update bingo.profiles
     set display_name = v_name, name_set_at = coalesce(name_set_at, now())
   where id = v_uid
  returning * into v_profile;
  return v_profile;
end $$;

-- create or replace keeps existing grants, but re-apply to be safe.
select bingo.grant_api();
