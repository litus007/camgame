-- PopToy - mode online supervisat per adults identificats i habitats per l'administracio.
-- Executa aquest fitxer sencer un cop al SQL Editor de Supabase.
-- Seguretat: les taules tenen RLS i no es poden llegir ni escriure directament.
-- Tot passa per funcions validades; la clau service_role no surt mai del servidor.

create extension if not exists pgcrypto;

-- ---------- Taules ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text not null default 'Adult',
  centre text not null default '',
  role text not null default 'adult' check (role in ('adult', 'admin')),
  verified boolean not null default false,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null default '',
  adult_id uuid not null references public.profiles(id) on delete cascade,
  centre text not null default '',
  game_id text not null,
  duration int not null check (duration in (30, 45, 60)),
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '4 hours'
);
create index if not exists sessions_code_idx on public.sessions(code);

create table if not exists public.session_players (
  id bigserial primary key,
  session_id uuid not null references public.sessions(id) on delete cascade,
  token text not null,
  nickname text not null,
  joined_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  unique (session_id, token)
);
create index if not exists session_players_session_idx on public.session_players(session_id);

create table if not exists public.session_scores (
  id bigserial primary key,
  session_id uuid not null references public.sessions(id) on delete cascade,
  player_id bigint not null references public.session_players(id) on delete cascade unique,
  score int not null check (score >= 0 and score <= 100000),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.sessions enable row level security;
alter table public.session_players enable row level security;
alter table public.session_scores enable row level security;

revoke all on table public.profiles, public.sessions, public.session_players, public.session_scores from anon, authenticated;

-- ---------- Perfil automatic en registrar-se ----------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_name text;
  v_centre text;
begin
  v_name := left(trim(regexp_replace(coalesce(new.raw_user_meta_data->>'display_name', ''), '[[:cntrl:]]', '', 'g')), 40);
  if length(v_name) < 2 then
    v_name := left(split_part(lower(coalesce(new.email, 'adult')), '@', 1), 40);
  end if;
  v_centre := left(trim(regexp_replace(coalesce(new.raw_user_meta_data->>'centre', ''), '[[:cntrl:]]', '', 'g')), 40);
  insert into public.profiles (id, email, display_name, centre)
  values (new.id, lower(coalesce(new.email, '')), v_name, v_centre)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Ajuda interna ----------
create or replace function public.online_is_admin()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin');
$$;

-- ---------- Adults ----------
create or replace function public.online_me()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  p public.profiles;
  uid uuid := auth.uid();
begin
  if uid is null then return jsonb_build_object('logged', false); end if;
  select * into p from public.profiles where id = uid;
  if not found then return jsonb_build_object('logged', false); end if;
  return jsonb_build_object(
    'logged', true, 'email', p.email, 'display_name', p.display_name,
    'centre', p.centre, 'role', p.role, 'verified', p.verified, 'is_admin', p.role = 'admin');
end $$;

create or replace function public.adult_update_profile(p_name text, p_centre text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := auth.uid();
  v_name text;
  v_centre text;
begin
  if uid is null then raise exception 'not_logged'; end if;
  v_name := left(trim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]', '', 'g')), 40);
  v_centre := left(trim(regexp_replace(coalesce(p_centre, ''), '[[:cntrl:]]', '', 'g')), 40);
  if length(v_name) < 2 then raise exception 'bad_input'; end if;
  update public.profiles set display_name = v_name, centre = v_centre where id = uid;
  return public.online_me();
end $$;

create or replace function public.adult_create_session(p_title text, p_game text, p_duration int, p_centre text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := auth.uid();
  p public.profiles;
  s public.sessions;
  v_code text;
  v_title text;
  v_centre text;
  v_alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if uid is null then raise exception 'not_logged'; end if;
  select * into p from public.profiles where id = uid;
  if not found or p.verified is not true then raise exception 'not_verified'; end if;
  if p_game is null or p_game not in ('scrub', 'bubbles', 'ball', 'defend', 'statue', 'mirror', 'soccer', 'fish', 'rhythm', 'sequence', 'tug') then
    raise exception 'bad_input';
  end if;
  if p_duration is null or p_duration not in (30, 45, 60) then raise exception 'bad_input'; end if;
  v_title := left(trim(regexp_replace(coalesce(p_title, ''), '[[:cntrl:]]', '', 'g')), 60);
  v_centre := left(trim(regexp_replace(coalesce(nullif(trim(coalesce(p_centre, '')), ''), p.centre, ''), '[[:cntrl:]]', '', 'g')), 40);

  delete from public.sessions where expires_at < now() - interval '1 day';

  for attempt in 1..8 loop
    v_code := '';
    for pos in 1..6 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.sessions where code = v_code);
    v_code := null;
  end loop;
  if v_code is null then raise exception 'try_again'; end if;

  insert into public.sessions (code, title, adult_id, centre, game_id, duration, expires_at)
  values (v_code, v_title, uid, v_centre, p_game, p_duration, now() + interval '4 hours')
  returning * into s;

  return jsonb_build_object(
    'code', s.code, 'title', s.title, 'adult_name', p.display_name, 'centre', s.centre,
    'game_id', s.game_id, 'duration', s.duration, 'status', s.status,
    'expires_at', s.expires_at, 'adult_verified', true);
end $$;

create or replace function public.adult_my_sessions()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'not_logged'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'code', s.code, 'title', s.title, 'centre', s.centre, 'game_id', s.game_id,
      'duration', s.duration, 'status', s.status, 'expires_at', s.expires_at,
      'players', (select count(*) from public.session_players sp where sp.session_id = s.id)
    ) order by s.created_at desc)
    from (
      select * from public.sessions
      where adult_id = auth.uid() and expires_at > now()
      order by created_at desc limit 20
    ) s
  ), '[]'::jsonb);
end $$;

create or replace function public.adult_close_session(p_code text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := auth.uid();
  v_code text := upper(trim(coalesce(p_code, '')));
begin
  if uid is null then raise exception 'not_logged'; end if;
  if v_code !~ '^[A-Z0-9]{6}$' then raise exception 'bad_code'; end if;
  update public.sessions set status = 'closed' where code = v_code and adult_id = uid and status = 'open';
  if not found then raise exception 'bad_code'; end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- Jugadors ----------
create or replace function public.session_join(p_code text, p_nick text, p_token text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  v_token text := trim(coalesce(p_token, ''));
  v_nick text;
  s public.sessions;
  p public.profiles;
  pl public.session_players;
  v_count int;
begin
  if v_code !~ '^[A-Z0-9]{6}$' then raise exception 'bad_code'; end if;
  if v_token !~ '^[A-Za-z0-9_-]{16,80}$' then raise exception 'bad_input'; end if;
  v_nick := left(trim(regexp_replace(coalesce(p_nick, ''), '[[:cntrl:]]', '', 'g')), 16);
  if length(v_nick) < 2 then raise exception 'bad_nick'; end if;

  select * into s from public.sessions where code = v_code and status = 'open' and expires_at > now();
  if not found then raise exception 'bad_code'; end if;

  select * into pl from public.session_players where session_id = s.id and token = v_token;
  if not found then
    select count(*) into v_count from public.session_players where session_id = s.id;
    if v_count >= 60 then raise exception 'full'; end if;
    insert into public.session_players (session_id, token, nickname)
    values (s.id, v_token, v_nick) returning * into pl;
  else
    update public.session_players set nickname = v_nick, last_seen = now() where id = pl.id;
  end if;

  select * into p from public.profiles where id = s.adult_id;
  return jsonb_build_object(
    'code', s.code, 'title', s.title, 'adult_name', coalesce(p.display_name, 'Adult'),
    'centre', s.centre, 'game_id', s.game_id, 'duration', s.duration, 'status', s.status,
    'player_id', pl.id, 'adult_verified', coalesce(p.verified, false));
end $$;

create or replace function public.session_state(p_code text, p_token text default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  s public.sessions;
  p public.profiles;
  v_player_id bigint;
  v_board jsonb;
begin
  if v_code !~ '^[A-Z0-9]{6}$' then raise exception 'bad_code'; end if;
  select * into s from public.sessions where code = v_code and expires_at > now();
  if not found then raise exception 'bad_code'; end if;
  select * into p from public.profiles where id = s.adult_id;

  if p_token is not null and length(trim(p_token)) > 0 then
    select id into v_player_id from public.session_players where session_id = s.id and token = trim(p_token);
  end if;

  select coalesce(jsonb_agg(row_obj order by score desc, joined_at asc), '[]'::jsonb) into v_board
  from (
    select sp.joined_at, coalesce(sc.score, 0) as score,
      jsonb_build_object('player_id', sp.id, 'nickname', sp.nickname, 'score', coalesce(sc.score, 0),
        'mine', (v_player_id is not null and sp.id = v_player_id)) as row_obj
    from public.session_players sp
    left join public.session_scores sc on sc.player_id = sp.id
    where sp.session_id = s.id
    order by coalesce(sc.score, 0) desc, sp.joined_at asc
    limit 60
  ) t;

  return jsonb_build_object(
    'code', s.code, 'title', s.title, 'adult_name', coalesce(p.display_name, 'Adult'),
    'centre', s.centre, 'game_id', s.game_id, 'duration', s.duration, 'status', s.status,
    'expires_at', s.expires_at, 'adult_verified', coalesce(p.verified, false),
    'players', (select count(*) from public.session_players sp where sp.session_id = s.id),
    'my_score', coalesce((select sc.score from public.session_scores sc where sc.player_id = v_player_id), 0),
    'board', v_board);
end $$;

create or replace function public.session_submit_score(p_code text, p_token text, p_game text, p_duration int, p_score int)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  s public.sessions;
  pl public.session_players;
  v_best int;
  v_rank int;
begin
  if v_code !~ '^[A-Z0-9]{6}$' then raise exception 'bad_code'; end if;
  if p_game is null or p_duration is null or p_score is null then raise exception 'bad_input'; end if;
  if p_score < 0 or p_score > 100000 then raise exception 'bad_input'; end if;
  select * into s from public.sessions where code = v_code and status = 'open' and expires_at > now();
  if not found then raise exception 'bad_code'; end if;
  if s.game_id <> p_game or s.duration <> p_duration then raise exception 'mismatch'; end if;
  select * into pl from public.session_players where session_id = s.id and token = trim(coalesce(p_token, ''));
  if not found then raise exception 'not_joined'; end if;

  insert into public.session_scores (session_id, player_id, score)
  values (s.id, pl.id, p_score)
  on conflict (player_id) do update
    set score = greatest(public.session_scores.score, excluded.score), updated_at = now()
  returning score into v_best;
  update public.session_players set last_seen = now() where id = pl.id;

  select count(*) + 1 into v_rank from public.session_scores sc
  where sc.session_id = s.id and sc.player_id <> pl.id and sc.score > v_best;

  return jsonb_build_object('ok', true, 'best', v_best, 'rank', v_rank);
end $$;

-- ---------- Administracio ----------
create or replace function public.admin_list_adults()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.online_is_admin() then raise exception 'forbidden'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id, 'email', p.email, 'display_name', p.display_name, 'centre', p.centre,
      'verified', p.verified, 'role', p.role, 'created_at', p.created_at
    ) order by p.verified asc, p.created_at desc)
    from (
      select * from public.profiles order by verified asc, created_at desc limit 200
    ) p
  ), '[]'::jsonb);
end $$;

create or replace function public.admin_set_verified(p_user uuid, p_verified boolean)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.online_is_admin() then raise exception 'forbidden'; end if;
  if p_user is null then raise exception 'bad_input'; end if;
  update public.profiles
    set verified = coalesce(p_verified, false),
        verified_at = case when coalesce(p_verified, false) then now() else null end
    where id = p_user;
  if not found then raise exception 'bad_input'; end if;
  if coalesce(p_verified, false) = false then
    update public.sessions set status = 'closed' where adult_id = p_user and status = 'open';
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- Permisos ----------
revoke all on function public.handle_new_user() from public;
revoke all on function public.online_is_admin() from public;
revoke all on function public.online_me() from public;
revoke all on function public.adult_update_profile(text, text) from public;
revoke all on function public.adult_create_session(text, text, int, text) from public;
revoke all on function public.adult_my_sessions() from public;
revoke all on function public.adult_close_session(text) from public;
revoke all on function public.session_join(text, text, text) from public;
revoke all on function public.session_state(text, text) from public;
revoke all on function public.session_submit_score(text, text, text, int, int) from public;
revoke all on function public.admin_list_adults() from public;
revoke all on function public.admin_set_verified(uuid, boolean) from public;

grant execute on function public.online_me() to anon, authenticated;
grant execute on function public.adult_update_profile(text, text) to authenticated;
grant execute on function public.adult_create_session(text, text, int, text) to authenticated;
grant execute on function public.adult_my_sessions() to authenticated;
grant execute on function public.adult_close_session(text) to authenticated;
grant execute on function public.session_join(text, text, text) to anon, authenticated;
grant execute on function public.session_state(text, text) to anon, authenticated;
grant execute on function public.session_submit_score(text, text, text, int, int) to anon, authenticated;
grant execute on function public.admin_list_adults() to authenticated;
grant execute on function public.admin_set_verified(uuid, boolean) to authenticated;

-- ---------- Primer administrador ----------
-- Registra't a la web (Crea compte), tanca aquest quadre i executa aixo amb el teu correu:
-- update public.profiles set role = 'admin', verified = true where email = 'el-teu-correu@exemple.cat';
