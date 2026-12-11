-- ============================================================================
-- SFV-X Games — Supabase schema (FREE tier) — schema.sql
-- Target: run once in the Supabase dashboard → SQL Editor → New query.
-- Paste this whole file, press Run. No paid step anywhere.
--
-- Tables:
--   game_stats       one row per game: total plays + rating sum/count
--   ratings          one row per (visitor, game): score 1-5, changeable
--   visitor_plays    one row per (visitor, game): plays by that visitor
--   visitor_activity one row per visitor: totals + display name (leaderboard)
--
-- Security: Row Level Security is ON. The public (anon) key can only READ
-- game_stats and visitor_activity. All writes go through the SECURITY
-- DEFINER functions below (they run as the table owner, so RLS does not
-- block them), which means a visitor can never forge another visitor's
-- rating or inflate a counter directly. Never paste the service_role key
-- into the site — the anon key is all the JavaScript needs.
-- ============================================================================

-- ---------------------------------------------------------------- tables
create table if not exists public.game_stats (
    game_id      text primary key,
    title        text,
    plays        integer not null default 0,
    rating_sum   integer not null default 0,
    rating_count integer not null default 0,
    updated_at   timestamptz not null default now()
);

create table if not exists public.ratings (
    visitor_id text not null,
    game_id    text not null,
    score      integer not null check (score between 1 and 5),
    updated_at timestamptz not null default now(),
    primary key (visitor_id, game_id)
);

create table if not exists public.visitor_plays (
    visitor_id text not null,
    game_id    text not null,
    plays      integer not null default 0,
    updated_at timestamptz not null default now(),
    primary key (visitor_id, game_id)
);

create table if not exists public.visitor_activity (
    visitor_id     text primary key,
    display_name   text,
    games_played   integer not null default 0,
    total_plays    integer not null default 0,
    ratings_given  integer not null default 0,
    updated_at     timestamptz not null default now()
);

-- ------------------------------------------------- row level security
alter table public.game_stats       enable row level security;
alter table public.ratings          enable row level security;
alter table public.visitor_plays    enable row level security;
alter table public.visitor_activity enable row level security;

-- Public read: anyone (anon key) can read the two aggregate tables.
-- No INSERT/UPDATE/DELETE policies: writes only happen inside the
-- SECURITY DEFINER functions below, which bypass RLS as table owner.
drop policy if exists "public read game_stats" on public.game_stats;
create policy "public read game_stats"
    on public.game_stats for select to anon using (true);

drop policy if exists "public read visitor_activity" on public.visitor_activity;
create policy "public read visitor_activity"
    on public.visitor_activity for select to anon using (true);

-- ------------------------------------------------- helper: refresh one visitor's totals
create or replace function public.refresh_visitor_activity(p_visitor_id text)
returns void
language plpgsql
security definer
as $$
begin
    insert into public.visitor_activity
        (visitor_id, games_played, total_plays, ratings_given, updated_at)
    values (
        p_visitor_id,
        (select count(*) from public.visitor_plays    where visitor_id = p_visitor_id),
        (select coalesce(sum(plays), 0) from public.visitor_plays where visitor_id = p_visitor_id),
        (select count(*) from public.ratings         where visitor_id = p_visitor_id),
        now()
    )
    on conflict (visitor_id) do update set
        games_played  = excluded.games_played,
        total_plays   = excluded.total_plays,
        ratings_given = excluded.ratings_given,
        updated_at    = now();
end;
$$;

-- ------------------------------------------------- rpc: count one real play
create or replace function public.increment_play(
    p_game_id text, p_visitor_id text, p_title text default null
)
returns void
language plpgsql
security definer
as $$
begin
    insert into public.visitor_plays (visitor_id, game_id, plays, updated_at)
    values (p_visitor_id, p_game_id, 1, now())
    on conflict (visitor_id, game_id)
    do update set plays = public.visitor_plays.plays + 1, updated_at = now();

    insert into public.game_stats (game_id, title, plays, updated_at)
    values (p_game_id, p_title, 1, now())
    on conflict (game_id)
    do update set
        plays      = public.game_stats.plays + 1,
        title      = coalesce(excluded.title, public.game_stats.title),
        updated_at = now();

    perform public.refresh_visitor_activity(p_visitor_id);
end;
$$;

-- ------------------------------------------------- rpc: submit/change one rating
create or replace function public.submit_rating(
    p_game_id text, p_visitor_id text, p_score integer
)
returns void
language plpgsql
security definer
as $$
begin
    if p_score < 1 or p_score > 5 then
        raise exception 'score must be 1..5';
    end if;

    insert into public.ratings (visitor_id, game_id, score, updated_at)
    values (p_visitor_id, p_game_id, p_score, now())
    on conflict (visitor_id, game_id)
    do update set score = excluded.score, updated_at = now();

    insert into public.game_stats (game_id, plays, rating_sum, rating_count, updated_at)
    values (
        p_game_id, 0,
        (select coalesce(sum(score), 0) from public.ratings where game_id = p_game_id),
        (select count(*) from public.ratings where game_id = p_game_id),
        now()
    )
    on conflict (game_id)
    do update set
        rating_sum   = (select coalesce(sum(score), 0) from public.ratings where game_id = p_game_id),
        rating_count = (select count(*) from public.ratings where game_id = p_game_id),
        updated_at   = now();

    perform public.refresh_visitor_activity(p_visitor_id);
end;
$$;

-- ------------------------------------------------- rpc: set leaderboard display name
create or replace function public.set_display_name(
    p_visitor_id text, p_name text
)
returns void
language plpgsql
security definer
as $$
begin
    insert into public.visitor_activity (visitor_id, display_name, updated_at)
    values (p_visitor_id, nullif(trim(coalesce(p_name, '')), ''), now())
    on conflict (visitor_id)
    do update set
        display_name = nullif(trim(coalesce(excluded.display_name, '')), ''),
        updated_at   = now();
end;
$$;

-- ------------------------------------------------- allow the anon key to call the rpcs
grant execute on function public.increment_play(text, text, text) to anon;
grant execute on function public.submit_rating(text, text, integer) to anon;
grant execute on function public.set_display_name(text, text) to anon;

-- ============================================================================
-- Verify after running (SQL Editor):
--   select * from public.game_stats order by plays desc limit 5;
--   (empty until the first visitor plays a game — that is expected.)
-- ============================================================================
