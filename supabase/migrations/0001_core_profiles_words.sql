begin;

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  display_name text,
  avatar text not null default 'LX',
  country text,
  team text check (team in ('blue','red')),
  elo integer not null default 300 check (elo >= 0),
  peak_elo integer not null default 300 check (peak_elo >= 0),
  season_elo integer not null default 300 check (season_elo >= 0),
  season integer not null default 1 check (season >= 1),
  wins integer not null default 0 check (wins >= 0),
  losses integer not null default 0 check (losses >= 0),
  draws integer not null default 0 check (draws >= 0),
  streak integer not null default 0 check (streak >= 0),
  best_streak integer not null default 0 check (best_streak >= 0),
  placement_done boolean not null default false,
  xp integer not null default 0 check (xp >= 0),
  level integer not null default 1 check (level >= 1),
  team_contribution integer not null default 0 check (team_contribution >= 0),
  games_played integer not null default 0 check (games_played >= 0),
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object'),
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  last_online timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles(id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated on public.profiles;
create trigger trg_profiles_updated
before update on public.profiles
for each row execute function public.set_updated_at();

create index if not exists profiles_elo_idx on public.profiles(elo desc);
create index if not exists profiles_wins_idx on public.profiles(wins desc);
create index if not exists profiles_season_elo_idx on public.profiles(season_elo desc);
create index if not exists profiles_team_idx on public.profiles(team);
create index if not exists profiles_last_online_idx on public.profiles(last_online desc);

create table if not exists public.game_words (
  length smallint not null check (length between 4 and 6),
  word text not null,
  is_answer boolean not null default false,
  primary key (length, word),
  check (word = lower(word)),
  check (word ~ '^[a-z]+$'),
  check (char_length(word) = length)
);
create index if not exists game_words_answers_idx on public.game_words(length) where is_answer;

create or replace view public.leaderboard_global with (security_invoker = false) as
select id, username as name, display_name, avatar, country, elo, peak_elo, wins, xp, season_elo
from public.profiles where username is not null;
create or replace view public.leaderboard_peak with (security_invoker = false) as
select id, username as name, display_name, avatar, country, elo, peak_elo, wins, xp, season_elo
from public.profiles where username is not null;
create or replace view public.leaderboard_wins with (security_invoker = false) as
select id, username as name, display_name, avatar, country, elo, peak_elo, wins, xp, season_elo
from public.profiles where username is not null;
create or replace view public.leaderboard_xp with (security_invoker = false) as
select id, username as name, display_name, avatar, country, elo, peak_elo, wins, xp, season_elo
from public.profiles where username is not null;
create or replace view public.leaderboard_season with (security_invoker = false) as
select id, username as name, display_name, avatar, country, elo, peak_elo, wins, xp, season_elo
from public.profiles where username is not null;
create or replace view public.leaderboard_country with (security_invoker = false) as
select country, count(*) as players, sum(elo) as total_elo, max(elo) as top_elo, round(avg(elo)) as avg_elo
from public.profiles where username is not null and country is not null group by country;
create or replace view public.usernames with (security_invoker = false) as
select id, username, display_name, avatar, country, elo, wins, peak_elo, team
from public.profiles where username is not null;
create or replace view public.team_stats with (security_invoker = false) as
select team, count(*) as players, sum(elo) as total_elo, sum(team_contribution) as contribution
from public.profiles where team is not null group by team;

create or replace function public.save_profile_settings(
  p_username text,
  p_display_name text,
  p_avatar text,
  p_country text,
  p_settings jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_username text := nullif(upper(trim(p_username)), '');
  v_country text := nullif(upper(trim(p_country)), '');
  v_profile public.profiles;
begin
  if v_user is null then raise exception using errcode = '28000', message = 'AUTH_REQUIRED'; end if;
  if v_username is not null and (char_length(v_username) > 14 or v_username !~ '^[A-Z0-9_]+$') then
    raise exception using errcode = '22023', message = 'INVALID_USERNAME';
  end if;
  if v_country is not null and v_country !~ '^[A-Z]{2}$' then
    raise exception using errcode = '22023', message = 'INVALID_COUNTRY';
  end if;
  if p_settings is not null and (jsonb_typeof(p_settings) <> 'object' or octet_length(p_settings::text) > 16384) then
    raise exception using errcode = '22023', message = 'INVALID_SETTINGS';
  end if;
  update public.profiles
     set username = v_username,
         display_name = nullif(trim(p_display_name), ''),
         avatar = coalesce(nullif(trim(p_avatar), ''), avatar),
         country = v_country,
         team = coalesce(team, case when mod(get_byte(decode(md5(coalesce(v_username, v_user::text)), 'hex'), 0), 2) = 0 then 'blue' else 'red' end),
         settings = coalesce(p_settings, settings),
         last_online = now()
   where id = v_user
   returning * into v_profile;
  if not found then raise exception using errcode = 'P0002', message = 'PROFILE_NOT_FOUND'; end if;
  return jsonb_build_object('id', v_profile.id, 'username', v_profile.username, 'display_name', v_profile.display_name, 'avatar', v_profile.avatar, 'country', v_profile.country, 'team', v_profile.team, 'settings', v_profile.settings);
exception when unique_violation then
  raise exception using errcode = '23505', message = 'USERNAME_TAKEN';
end;
$$;

alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
revoke all on public.game_words from anon, authenticated;
grant select on public.profiles to authenticated;
grant select on public.leaderboard_global, public.leaderboard_peak, public.leaderboard_wins, public.leaderboard_xp, public.leaderboard_season, public.leaderboard_country, public.usernames, public.team_stats to anon, authenticated;
drop policy if exists profiles_select_own on public.profiles;
drop policy if exists profiles_update_settings on public.profiles;
drop policy if exists profiles_update_own on public.profiles;
drop policy if exists profiles_insert_own on public.profiles;
drop policy if exists profiles_delete_own on public.profiles;
create policy profiles_select_own on public.profiles for select to authenticated using (auth.uid() = id);
revoke all on function public.save_profile_settings(text,text,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.save_profile_settings(text,text,text,text,jsonb) to authenticated;

commit;
