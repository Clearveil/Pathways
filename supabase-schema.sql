-- Pathways schema. Regenerated 2026-09-03 from the app's actual data shape.
-- Already applied to the live project as migrations `pathways_initial_schema`
-- and `lock_down_handle_new_user`. Kept here as the reference copy.
--
-- Design decisions:
--   1. Every table has user_id, not nullable. Primary keys are (user_id, id).
--      The app generates ids client-side (short random strings for old rows,
--      UUIDs for new ones), so id is text and can never collide across users.
--   2. Row-level security is ON everywhere. A query cannot see another user's
--      rows even if application code forgets to filter. Safety net, not plan.
--   3. One open test window at a time is enforced by a trigger that looks at
--      BOTH interventions and foods, plus a partial unique index on each table.
--   4. updated_at is set by the database on every update, so it can't drift.
--   5. profiles.plan exists from day one so a paywall has somewhere to check.

-- ---------------------------------------------------------------------------
-- profiles: one row per user, created automatically on signup
-- ---------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users on delete cascade,
  email       text,
  plan        text not null default 'free',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- entries: one per day. The measurement stream everything else is judged against.
-- ---------------------------------------------------------------------------
create table public.entries (
  user_id        uuid not null references auth.users on delete cascade,
  id             text not null,
  date           date not null,
  energy         smallint check (energy between 1 and 10),
  inflammation   smallint check (inflammation between 1 and 10),
  flare          boolean not null default false,
  severity       smallint check (severity between 1 and 5),
  activity       text check (activity in ('rest','light','moderate','hard')),
  activity_note  text,
  notes          text,
  taken          jsonb not null default '[]',   -- intervention ids checked off
  meals_done     jsonb not null default '[]',   -- plan keys of planned meals eaten
  wo_status      jsonb not null default '{}',   -- plan key -> done | modified | skipped
  extras         jsonb not null default '[]',   -- unplanned meals: [{id, meal, items}]
  extra_workouts jsonb not null default '[]',   -- unplanned activity: [{id, workout, details}]
  updated_at     timestamptz not null default now(),
  primary key (user_id, id),
  unique (user_id, date)
);

-- ---------------------------------------------------------------------------
-- foods: reference list, not a diary
-- ---------------------------------------------------------------------------
create table public.foods (
  user_id      uuid not null references auth.users on delete cascade,
  id           text not null,
  name         text not null,
  category     text,
  status       text not null default 'unknown'
               check (status in ('tolerated','not tolerated','unknown','testing')),
  confidence   text not null default 'low' check (confidence in ('low','medium','high')),
  last_tested  date,
  updated_at   timestamptz not null default now(),
  primary key (user_id, id)
);

-- ---------------------------------------------------------------------------
-- interventions: supplements and treatments, conventional and otherwise
-- ---------------------------------------------------------------------------
create table public.interventions (
  user_id     uuid not null references auth.users on delete cascade,
  id          text not null,
  name        text not null,
  type        text not null default 'supplement'
              check (type in ('supplement','western','naturopathic','lifestyle')),
  dose        text,
  source      text,                          -- who recommended it
  start_date  date,
  end_date    date,                          -- null means currently on
  status      text not null default 'baseline'
              check (status in ('baseline','testing','established','discontinued')),
  outcome     text,
  updated_at  timestamptz not null default now(),
  primary key (user_id, id)
);

-- ---------------------------------------------------------------------------
-- meal_plan / workout_plan: imported schedules. Entries reference rows by plan_key.
-- ---------------------------------------------------------------------------
create table public.meal_plan (
  user_id    uuid not null references auth.users on delete cascade,
  id         text not null,
  date       date not null,
  meal       text not null,
  items      text,
  plan_key   text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table public.workout_plan (
  user_id    uuid not null references auth.users on delete cascade,
  id         text not null,
  date       date not null,
  workout    text not null,
  details    text,
  plan_key   text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- ---------------------------------------------------------------------------
-- The rule that matters most: one open test window at a time, across BOTH
-- supplements and foods. The partial indexes catch two open tests in the same
-- table even if two devices race; the trigger catches one in each table.
-- ---------------------------------------------------------------------------
create unique index one_open_intervention_test_per_user
  on public.interventions (user_id) where status = 'testing';

create unique index one_open_food_test_per_user
  on public.foods (user_id) where status = 'testing';

create or replace function public.enforce_one_open_test()
returns trigger language plpgsql
set search_path = public
as $$
begin
  if new.status = 'testing' then
    if exists (
         select 1 from public.interventions i
         where i.user_id = new.user_id and i.status = 'testing'
           and not (tg_table_name = 'interventions' and i.id = new.id))
       or exists (
         select 1 from public.foods f
         where f.user_id = new.user_id and f.status = 'testing'
           and not (tg_table_name = 'foods' and f.id = new.id))
    then
      raise exception 'One open test at a time. Close the current test before starting another.'
        using errcode = 'unique_violation';
    end if;
  end if;
  return new;
end $$;

create trigger t_one_open_test_interventions
  before insert or update on public.interventions
  for each row execute function public.enforce_one_open_test();

create trigger t_one_open_test_foods
  before insert or update on public.foods
  for each row execute function public.enforce_one_open_test();

-- ---------------------------------------------------------------------------
-- Indexes for the queries the app actually runs
-- ---------------------------------------------------------------------------
create index on public.entries (user_id, date desc);
create index on public.foods (user_id, status);
create index on public.interventions (user_id, status);
create index on public.meal_plan (user_id, date);
create index on public.workout_plan (user_id, date);

-- ---------------------------------------------------------------------------
-- Row-level security. (select auth.uid()) is evaluated once per query, not per row.
-- ---------------------------------------------------------------------------
alter table public.profiles      enable row level security;
alter table public.entries       enable row level security;
alter table public.foods         enable row level security;
alter table public.interventions enable row level security;
alter table public.meal_plan     enable row level security;
alter table public.workout_plan  enable row level security;

create policy "own profile" on public.profiles
  for all to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "own rows" on public.entries
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "own rows" on public.foods
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "own rows" on public.interventions
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "own rows" on public.meal_plan
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "own rows" on public.workout_plan
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Keep updated_at honest without trusting the client
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger t_entries       before update on public.entries       for each row execute function public.touch_updated_at();
create trigger t_foods         before update on public.foods         for each row execute function public.touch_updated_at();
create trigger t_interventions before update on public.interventions for each row execute function public.touch_updated_at();
create trigger t_meal_plan     before update on public.meal_plan     for each row execute function public.touch_updated_at();
create trigger t_workout_plan  before update on public.workout_plan  for each row execute function public.touch_updated_at();
create trigger t_profiles      before update on public.profiles      for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Create a profile row automatically when someone signs up
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email);
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- It only ever runs as a trigger; nobody should call it through the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Migration `structured_doses` (2026-09-07). Doses as numbers.
-- `dose` stays as the human-readable label; the numeric parts live beside it
-- so amounts can be compared across days and adjusted per day.
-- ---------------------------------------------------------------------------
alter table public.interventions
  add column dose_amount numeric,
  add column dose_unit   text,
  add column dose_note   text;

-- Actual amount taken per day: { intervention_id: amount }. `taken` remains
-- the list of ids checked off, so existing queries and insights keep working.
alter table public.entries
  add column doses jsonb not null default '{}';

-- ---------------------------------------------------------------------------
-- Migration `mental_clarity` (2026-09-14). Rated per day, 1 (fog) to 10 (sharp).
-- ---------------------------------------------------------------------------
alter table public.entries
  add column clarity smallint check (clarity between 1 and 10);

-- ---------------------------------------------------------------------------
-- Migration `routine_drinks_stress` (2026-11-06).
-- ---------------------------------------------------------------------------
-- Daily stress rating, 1 (calm) to 10 (overwhelmed).
-- Drinks as their own daily list: [{id, name, size, qty}].
-- Status of routine activities per day: { intervention_id: done | modified | skipped }.
alter table public.entries
  add column stress smallint check (stress between 1 and 10),
  add column drinks jsonb not null default '[]',
  add column activity_status jsonb not null default '{}';

-- Routine scheduling on everything in the Index.
--   doses_per_day: 1 = all at once; 2+ = split, each portion = dose_amount / doses_per_day.
--   days:          weekdays it's scheduled, 0 = Sunday .. 6 = Saturday; null = every day.
--   times:         optional local times 'HH:MM', one per portion.
alter table public.interventions
  add column doses_per_day smallint not null default 1 check (doses_per_day between 1 and 12),
  add column days smallint[] check (days is null or days <@ array[0,1,2,3,4,5,6]::smallint[]),
  add column times text[];

-- Kinds: supplement | medication | treatment | activity. Old values stay
-- allowed so an app still open on an older build can't fail a save.
alter table public.interventions drop constraint interventions_type_check;
alter table public.interventions add constraint interventions_type_check
  check (type in ('supplement','medication','treatment','activity','western','naturopathic','lifestyle'));
update public.interventions set type = case type
  when 'western' then 'medication' when 'naturopathic' then 'treatment' when 'lifestyle' then 'activity' else type end
where type in ('western','naturopathic','lifestyle');

-- ---------------------------------------------------------------------------
-- Migration `drinks_index_and_routine_extras` (2026-11-06).
-- ---------------------------------------------------------------------------
-- Drinks get their own Index section, stored in foods with kind = 'drink' so
-- tolerance status and the one-open-test rule apply to them automatically.
alter table public.foods
  add column kind text not null default 'food' check (kind in ('food','drink')),
  add column size text;   -- usual serving, e.g. '16 oz'

-- Taken or done outside the routine and not in the Index:
-- [{id, name, kind, amount, unit, qty}].
alter table public.entries
  add column routine_extras jsonb not null default '[]';

-- ---------------------------------------------------------------------------
-- Migration `activity_intensity` (2026-11-06).
-- ---------------------------------------------------------------------------
-- How hard an activity is, set once in the Index.
alter table public.interventions
  add column intensity text check (intensity in ('light','moderate','hard'));
-- True when the day's activity level was set automatically from the hardest
-- activity marked done; false when picked by hand.
alter table public.entries
  add column activity_auto boolean not null default false;

-- ---------------------------------------------------------------------------
-- Migration `profile_phone_and_consent` (2026-11-09).
-- ---------------------------------------------------------------------------
-- Optional phone, and a separate opt-in for marketing texts with the time
-- consent was given (TCPA: keep proof).
alter table public.profiles
  add column phone text,
  add column marketing_texts boolean not null default false,
  add column marketing_consent_at timestamptz;

-- New accounts copy phone + consent from signup metadata.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer
set search_path = public
as $$
declare
  ph text := nullif(trim(new.raw_user_meta_data->>'phone'), '');
  mk boolean := coalesce((new.raw_user_meta_data->>'marketing_texts')::boolean, false) and ph is not null;
begin
  insert into public.profiles (id, email, phone, marketing_texts, marketing_consent_at)
  values (new.id, new.email, ph, mk, case when mk then now() else null end);
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Signed-in users may change only phone and texting consent. plan can't be
-- changed from the browser, so a paywall can trust it.
revoke update on public.profiles from authenticated, anon;
grant update (phone, marketing_texts, marketing_consent_at) on public.profiles to authenticated;
revoke insert, delete on public.profiles from authenticated, anon;

-- ---------------------------------------------------------------------------
-- Migration `change_log_archive_reports` (2026-11-09).
-- ---------------------------------------------------------------------------
-- change_log: append-only history of Index changes and removed days, written
-- by triggers (security definer). Clients may read their own rows only.
--   columns: id, user_id, at, tbl, row_id, name, action (added|changed|removed),
--            field, old_value jsonb, new_value jsonb
-- interventions.archived_at / foods.archived_at: "Remove" archives instead of
--   deleting, so history keeps its names.
-- log_changes(): after insert/update/delete on interventions and foods (per
--   watched field), after delete on entries (full row kept for restore).
-- reports: every exported report with full content; read + insert only.
-- (Full DDL as applied is in the Supabase migration history.)

-- ---------------------------------------------------------------------------
-- Migration `dose_changes_with_reasons` (2026-12-08).
-- ---------------------------------------------------------------------------
-- Every dose change, with the day it took effect and the reason given.
-- Append-only like reports: the browser can read and add its own rows, and
-- can never edit or delete one, so the history can't be rewritten.
create table public.dose_changes (
  user_id         uuid not null references auth.users on delete cascade,
  id              text not null,
  intervention_id text not null,
  name            text not null,          -- item name at the time
  effective_date  date not null,
  from_amount     numeric,
  from_unit       text,
  to_amount       numeric,
  to_unit         text,
  reason          text,
  created_at      timestamptz not null default now(),
  primary key (user_id, id)
);
create index dose_changes_user_item on public.dose_changes (user_id, intervention_id, effective_date);
alter table public.dose_changes enable row level security;
create policy "dose_changes: read own" on public.dose_changes for select to authenticated using ((select auth.uid()) = user_id);
create policy "dose_changes: add own" on public.dose_changes for insert to authenticated with check ((select auth.uid()) = user_id);
revoke update, delete, truncate on public.dose_changes from authenticated, anon;

-- Why a day's amount differed from the usual dose: { intervention_id: text }.
alter table public.entries
  add column dose_notes jsonb not null default '{}';

-- ---------------------------------------------------------------------------
-- Migration `delete_my_account` (written 2026-12-19).
-- ---------------------------------------------------------------------------
-- The one exception to "never delete history": a person erasing their own
-- account. Every table points at auth.users with "on delete cascade", so
-- deleting the sign-in removes everything that belongs to it.

-- Same function as before, plus the first check in the DELETE branch. Without
-- it, erasing an account tries to log each removed row against an account
-- that no longer exists, and the whole deletion is refused.
create or replace function public.log_changes()
returns trigger language plpgsql security definer
set search_path = public
as $$
declare
  o jsonb; n jsonb; k text; watch text[];
begin
  if tg_table_name = 'interventions' then
    watch := array['name','type','dose_amount','dose_unit','dose_note','doses_per_day','days','times','start_date','end_date','status','intensity','archived_at'];
  elsif tg_table_name = 'foods' then
    watch := array['name','kind','size','category','status','confidence','archived_at'];
  end if;

  if tg_op = 'INSERT' then
    n := to_jsonb(new);
    insert into public.change_log (user_id, tbl, row_id, name, action, new_value)
    values (new.user_id, tg_table_name, new.id, n->>'name', 'added', n - 'user_id' - 'updated_at');
    return new;
  elsif tg_op = 'DELETE' then
    if not exists (select 1 from auth.users u where u.id = old.user_id) then
      return old;  -- the account itself is being erased
    end if;
    o := to_jsonb(old);
    insert into public.change_log (user_id, tbl, row_id, name, action, old_value)
    values (old.user_id, tg_table_name, old.id, coalesce(o->>'name', o->>'date'), 'removed', o - 'user_id');
    return old;
  else
    o := to_jsonb(old); n := to_jsonb(new);
    foreach k in array watch loop
      if (o->k) is distinct from (n->k) then
        insert into public.change_log (user_id, tbl, row_id, name, action, field, old_value, new_value)
        values (new.user_id, tg_table_name, new.id, n->>'name', 'changed', k, o->k, n->k);
      end if;
    end loop;
    return new;
  end if;
end $$;

-- Takes no input on purpose: it can only ever erase whoever is signed in.
create or replace function public.delete_my_account()
returns void language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  delete from auth.users where id = me;
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------------------------------------------------------------------------
-- Migration `phone_in_one_place` (2026-12-19).
-- ---------------------------------------------------------------------------
-- A phone number given at sign-up arrives as sign-up metadata. Supabase keeps
-- that in auth.users and again in auth.identities, so "Remove number" left
-- copies behind. handle_new_user still moves it into the profile; these keep
-- it out of everywhere else, including when Supabase rewrites the metadata
-- later in the same sign-up.
create or replace function public.strip_contact_metadata()
returns trigger language plpgsql
set search_path = ''
as $$
begin
  if tg_table_name = 'identities' then
    new.identity_data := new.identity_data - 'phone' - 'marketing_texts';
  else
    new.raw_user_meta_data := new.raw_user_meta_data - 'phone' - 'marketing_texts';
  end if;
  return new;
end $$;
revoke execute on function public.strip_contact_metadata() from public, anon, authenticated;

create trigger strip_contact_on_user_update
  before update of raw_user_meta_data on auth.users
  for each row execute function public.strip_contact_metadata();
create trigger strip_contact_on_identity
  before insert or update of identity_data on auth.identities
  for each row execute function public.strip_contact_metadata();

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer
set search_path = public
as $$
declare
  ph text := nullif(trim(new.raw_user_meta_data->>'phone'), '');
  mk boolean := coalesce((new.raw_user_meta_data->>'marketing_texts')::boolean, false) and ph is not null;
begin
  insert into public.profiles (id, email, phone, marketing_texts, marketing_consent_at)
  values (new.id, new.email, ph, mk, case when mk then now() else null end);
  -- Any update of this column drops the phone, through the trigger above.
  update auth.users set raw_user_meta_data = raw_user_meta_data where id = new.id;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Migration `own_measures` (2026-12-19).
-- ---------------------------------------------------------------------------
-- Things a person chooses to rate each day (headache, nausea, joint pain...),
-- next to the four built-in ratings. The name and direction live here; each
-- day's numbers live in entries.custom as { measure id: 1..10 }, so renaming
-- one never touches past ratings.
create table public.measures (
  user_id       uuid not null references auth.users on delete cascade,
  id            text not null,
  name          text not null check (char_length(btrim(name)) between 1 and 40),
  higher_better boolean not null default false,
  archived_at   timestamptz,               -- "Remove" archives; ratings are kept
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.measures enable row level security;
create policy "measures: read own" on public.measures for select to authenticated using ((select auth.uid()) = user_id);
create policy "measures: add own" on public.measures for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "measures: change own" on public.measures for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.measures from anon;
revoke delete, truncate on public.measures from authenticated;

create trigger t_measures before update on public.measures for each row execute function public.touch_updated_at();

-- Only whole numbers from 1 to 10, the same as every other rating.
create or replace function public.valid_ratings(r jsonb)
returns boolean language plpgsql immutable
set search_path = ''
as $$
declare v jsonb;
begin
  if r is null or jsonb_typeof(r) <> 'object' then return false; end if;
  for v in select value from jsonb_each(r) loop
    if jsonb_typeof(v) <> 'number' then return false; end if;
    if (v::text)::numeric not between 1 and 10 or (v::text)::numeric % 1 <> 0 then return false; end if;
  end loop;
  return true;
end $$;

alter table public.entries
  add column custom jsonb not null default '{}',
  add constraint entries_custom_ratings check (public.valid_ratings(custom));

-- At most 10 in use at a time. Checked after the whole save, so swapping one
-- for another in a single save works; the lock stops two devices adding an
-- eleventh at the same moment.
create or replace function public.enforce_measure_limit()
returns trigger language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('measures:' || new.user_id::text, 0));
  if (select count(*) from public.measures m where m.user_id = new.user_id and m.archived_at is null) > 10 then
    raise exception 'You can track up to 10 things of your own at a time.' using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke execute on function public.enforce_measure_limit() from public, anon, authenticated;
create trigger t_measure_limit after insert or update on public.measures
  for each row when (new.archived_at is null) execute function public.enforce_measure_limit();

-- Same function as before, plus measures in the list of what to watch.
create or replace function public.log_changes()
returns trigger language plpgsql security definer
set search_path = public
as $$
declare
  o jsonb; n jsonb; k text; watch text[];
begin
  if tg_table_name = 'interventions' then
    watch := array['name','type','dose_amount','dose_unit','dose_note','doses_per_day','days','times','start_date','end_date','status','intensity','archived_at'];
  elsif tg_table_name = 'foods' then
    watch := array['name','kind','size','category','status','confidence','archived_at'];
  elsif tg_table_name = 'measures' then
    watch := array['name','higher_better','archived_at'];
  end if;

  if tg_op = 'INSERT' then
    n := to_jsonb(new);
    insert into public.change_log (user_id, tbl, row_id, name, action, new_value)
    values (new.user_id, tg_table_name, new.id, n->>'name', 'added', n - 'user_id' - 'updated_at');
    return new;
  elsif tg_op = 'DELETE' then
    if not exists (select 1 from auth.users u where u.id = old.user_id) then
      return old;  -- the account itself is being erased
    end if;
    o := to_jsonb(old);
    insert into public.change_log (user_id, tbl, row_id, name, action, old_value)
    values (old.user_id, tg_table_name, old.id, coalesce(o->>'name', o->>'date'), 'removed', o - 'user_id');
    return old;
  else
    o := to_jsonb(old); n := to_jsonb(new);
    foreach k in array watch loop
      if (o->k) is distinct from (n->k) then
        insert into public.change_log (user_id, tbl, row_id, name, action, field, old_value, new_value)
        values (new.user_id, tg_table_name, new.id, n->>'name', 'changed', k, o->k, n->k);
      end if;
    end loop;
    return new;
  end if;
end $$;

create trigger t_log_measures after insert or update or delete on public.measures
  for each row execute function public.log_changes();

-- ---------------------------------------------------------------------------
-- Migration `symptoms_bowel_diagnoses` (2026-12-20).
-- ---------------------------------------------------------------------------
-- Symptoms a person usually gets, kept in their Index. Like measures, removing
-- one archives it, so past days keep their names and history.
create table public.symptoms (
  user_id     uuid not null references auth.users on delete cascade,
  id          text not null,
  name        text not null check (char_length(btrim(name)) between 1 and 40),
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.symptoms enable row level security;
create policy "symptoms: read own" on public.symptoms for select to authenticated using ((select auth.uid()) = user_id);
create policy "symptoms: add own" on public.symptoms for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "symptoms: change own" on public.symptoms for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.symptoms from anon;
revoke delete, truncate on public.symptoms from authenticated;
create trigger t_symptoms before update on public.symptoms for each row execute function public.touch_updated_at();

-- At most 40 in use at a time, so the Day view stays usable.
create or replace function public.enforce_symptom_limit()
returns trigger language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('symptoms:' || new.user_id::text, 0));
  if (select count(*) from public.symptoms s where s.user_id = new.user_id and s.archived_at is null) > 40 then
    raise exception 'You can keep up to 40 symptoms in your list at a time.' using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke execute on function public.enforce_symptom_limit() from public, anon, authenticated;
create trigger t_symptom_limit after insert or update on public.symptoms
  for each row when (new.archived_at is null) execute function public.enforce_symptom_limit();

-- A day's symptoms: [{ id, sid (Index symptom id, or null for a one-off),
-- name, triggers: [{ kind, name, day: 0 today | -1 yesterday }] }].
create or replace function public.valid_symptoms(s jsonb)
returns boolean language plpgsql immutable
set search_path = ''
as $$
declare v jsonb;
begin
  if s is null or jsonb_typeof(s) <> 'array' or jsonb_array_length(s) > 60 then return false; end if;
  for v in select value from jsonb_array_elements(s) loop
    if jsonb_typeof(v) <> 'object' or jsonb_typeof(v->'name') is distinct from 'string' then return false; end if;
    if char_length(btrim(v->>'name')) not between 1 and 40 then return false; end if;
    if v ? 'triggers' and (jsonb_typeof(v->'triggers') <> 'array' or jsonb_array_length(v->'triggers') > 80) then return false; end if;
  end loop;
  return true;
end $$;

-- A day's bowel movements: [{ id, type: 1..7 (the Bristol stool chart),
-- time: "HH:MM" or "" }].
create or replace function public.valid_bowel(b jsonb)
returns boolean language plpgsql immutable
set search_path = ''
as $$
declare v jsonb;
begin
  if b is null or jsonb_typeof(b) <> 'array' or jsonb_array_length(b) > 20 then return false; end if;
  for v in select value from jsonb_array_elements(b) loop
    if jsonb_typeof(v) <> 'object' or jsonb_typeof(v->'type') is distinct from 'number' then return false; end if;
    if (v->>'type')::numeric not between 1 and 7 or (v->>'type')::numeric % 1 <> 0 then return false; end if;
    if coalesce(v->>'time', '') !~ '^(([01][0-9]|2[0-3]):[0-5][0-9])?$' then return false; end if;
  end loop;
  return true;
end $$;

alter table public.entries
  add column symptoms jsonb not null default '[]',
  add column bowel jsonb not null default '[]',
  add column bowel_none boolean not null default false,
  add constraint entries_symptoms_valid check (public.valid_symptoms(symptoms)),
  add constraint entries_bowel_valid check (public.valid_bowel(bowel));

-- Diagnoses the person chooses to note on their profile. Only they can read
-- or change them; each report asks whether to include them.
create or replace function public.valid_diagnoses(d jsonb)
returns boolean language plpgsql immutable
set search_path = ''
as $$
declare v jsonb;
begin
  if d is null or jsonb_typeof(d) <> 'array' or jsonb_array_length(d) > 20 then return false; end if;
  for v in select value from jsonb_array_elements(d) loop
    if jsonb_typeof(v) <> 'string' or char_length(btrim(v #>> '{}')) not between 1 and 80 then return false; end if;
  end loop;
  return true;
end $$;
alter table public.profiles
  add column diagnoses jsonb not null default '[]',
  add constraint profiles_diagnoses_valid check (public.valid_diagnoses(diagnoses));
grant update (diagnoses) on public.profiles to authenticated;

-- Same function as before, plus symptoms in the list of what to watch.
create or replace function public.log_changes()
returns trigger language plpgsql security definer
set search_path = public
as $$
declare
  o jsonb; n jsonb; k text; watch text[];
begin
  if tg_table_name = 'interventions' then
    watch := array['name','type','dose_amount','dose_unit','dose_note','doses_per_day','days','times','start_date','end_date','status','intensity','archived_at'];
  elsif tg_table_name = 'foods' then
    watch := array['name','kind','size','category','status','confidence','archived_at'];
  elsif tg_table_name = 'measures' then
    watch := array['name','higher_better','archived_at'];
  elsif tg_table_name = 'symptoms' then
    watch := array['name','archived_at'];
  end if;

  if tg_op = 'INSERT' then
    n := to_jsonb(new);
    insert into public.change_log (user_id, tbl, row_id, name, action, new_value)
    values (new.user_id, tg_table_name, new.id, n->>'name', 'added', n - 'user_id' - 'updated_at');
    return new;
  elsif tg_op = 'DELETE' then
    if not exists (select 1 from auth.users u where u.id = old.user_id) then
      return old;  -- the account itself is being erased
    end if;
    o := to_jsonb(old);
    insert into public.change_log (user_id, tbl, row_id, name, action, old_value)
    values (old.user_id, tg_table_name, old.id, coalesce(o->>'name', o->>'date'), 'removed', o - 'user_id');
    return old;
  else
    o := to_jsonb(old); n := to_jsonb(new);
    foreach k in array watch loop
      if (o->k) is distinct from (n->k) then
        insert into public.change_log (user_id, tbl, row_id, name, action, field, old_value, new_value)
        values (new.user_id, tg_table_name, new.id, n->>'name', 'changed', k, o->k, n->k);
      end if;
    end loop;
    return new;
  end if;
end $$;

create trigger t_log_symptoms after insert or update or delete on public.symptoms
  for each row execute function public.log_changes();

-- ---------------------------------------------------------------------------
-- Migration `delete_unused_symptoms` (2026-12-21).
-- ---------------------------------------------------------------------------
-- A symptom taken off the list can be deleted for good, but only if it was
-- never ticked on any day: nothing in the history depends on it. Anything
-- logged stays archived, so past days keep their meaning. The same rule
-- foods follow.
grant delete on public.symptoms to authenticated;
create policy "symptoms: delete own unused" on public.symptoms for delete to authenticated
  using (
    (select auth.uid()) = user_id
    and archived_at is not null
    and not exists (
      select 1 from public.entries e
      where e.user_id = symptoms.user_id
        and e.symptoms @> jsonb_build_array(jsonb_build_object('sid', symptoms.id))
    )
  );

-- ---------------------------------------------------------------------------
-- Migration `food_products` (2026-12-21).
-- ---------------------------------------------------------------------------
-- Detailed food tracking. Only adds things: the app from before this keeps
-- working against the same database (see "Safe point" in docs/CONTEXT.md).
--
-- products: foods a person has scanned, looked up or typed in. Private to
-- them. `codes` holds every barcode (or Amazon sticker) that leads to it.
-- Nutrients are per 100 g or per serving, as `per` says; one nobody listed
-- is left out, never 0. What was eaten is stored with the day itself, in
-- entries.extras, so correcting a product never rewrites the past.
create or replace function public.valid_nutrients(n jsonb)
returns boolean language plpgsql immutable
set search_path = ''
as $$
declare v jsonb;
begin
  if n is null or jsonb_typeof(n) <> 'object' then return false; end if;
  for v in select value from jsonb_each(n) loop
    if jsonb_typeof(v) <> 'number' then return false; end if;
    if (v::text)::numeric not between 0 and 1000000 then return false; end if;
  end loop;
  return true;
end $$;

create table public.products (
  user_id       uuid not null references auth.users on delete cascade,
  id            text not null,
  name          text not null check (char_length(btrim(name)) between 1 and 160),
  brand         text check (char_length(brand) <= 120),
  codes         jsonb not null default '[]' check (jsonb_typeof(codes) = 'array' and jsonb_array_length(codes) <= 20),
  serving       text check (char_length(serving) <= 80),
  serving_grams numeric check (serving_grams > 0 and serving_grams <= 10000),
  per           text not null default '100 g' check (per in ('100 g','serving')),
  nutrients     jsonb not null default '{}' check (public.valid_nutrients(nutrients)),
  ingredients   text check (char_length(ingredients) <= 6000),
  allergens     jsonb not null default '[]' check (jsonb_typeof(allergens) = 'array' and jsonb_array_length(allergens) <= 60),
  source        text check (char_length(source) <= 60),
  source_link   text check (char_length(source_link) <= 300),
  archived_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.products enable row level security;
create policy "products: read own" on public.products for select to authenticated using ((select auth.uid()) = user_id);
create policy "products: add own" on public.products for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "products: change own" on public.products for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.products from anon;
revoke delete, truncate on public.products from authenticated;
create trigger t_products before update on public.products for each row execute function public.touch_updated_at();

-- How a person wants to track food. Everyone starts, and stays, in simple.
alter table public.profiles
  add column food_mode text not null default 'simple' check (food_mode in ('simple','detailed'));
grant update (food_mode) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- Migration `food_show_calories` (2026-12-21).
-- ---------------------------------------------------------------------------
-- Calories stay hidden in Detailed food tracking unless the person turns
-- them on. Seeing them makes some people overthink what they eat.
alter table public.profiles
  add column show_calories boolean not null default false;
grant update (show_calories) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- Migration `supplement_products` (2026-12-23).
-- ---------------------------------------------------------------------------
-- Scanning into the Index. Only adds columns with safe defaults, so the app
-- from before this keeps working against the same database.
--
-- products.kind / contents: a supplement keeps its label as printed,
--   [{ name, amount, unit, in }], instead of food nutrients.
-- foods.product_id: the exact product a food or drink in the Index is.
-- interventions.matches: every product a supplement has been matched to, with
--   the day each began and how a dose turns into servings. Past days go by
--   the match they had, so matching a new bottle never rewrites them. No
--   foreign keys: products are archived, never deleted, and each kind of row
--   is saved on its own.
alter table public.products
  add column kind text not null default 'food' check (kind in ('food','supplement')),
  add column contents jsonb not null default '[]' check (jsonb_typeof(contents) = 'array' and jsonb_array_length(contents) <= 150);
alter table public.foods
  add column product_id text check (char_length(product_id) <= 64);
alter table public.interventions
  add column matches jsonb not null default '[]' check (jsonb_typeof(matches) = 'array' and jsonb_array_length(matches) <= 100);

-- ---------------------------------------------------------------------------
-- Migration `sensitivities` (2026-12-23).
-- ---------------------------------------------------------------------------
-- What a person avoids, checked against anything they scan. Only adds a table,
-- so the app from before this keeps working against the same database.
-- Removing one archives it. Nothing logged on a day depends on one, so a
-- removed one can also be deleted for good; the change log keeps that it was.
create table public.sensitivities (
  user_id     uuid not null references auth.users on delete cascade,
  id          text not null,
  name        text not null check (char_length(btrim(name)) between 1 and 60),
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.sensitivities enable row level security;
create policy "sensitivities: read own" on public.sensitivities for select to authenticated using ((select auth.uid()) = user_id);
create policy "sensitivities: add own" on public.sensitivities for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "sensitivities: change own" on public.sensitivities for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "sensitivities: delete own removed" on public.sensitivities for delete to authenticated using ((select auth.uid()) = user_id and archived_at is not null);
revoke all on public.sensitivities from anon;
revoke truncate on public.sensitivities from authenticated;
create trigger t_sensitivities before update on public.sensitivities for each row execute function public.touch_updated_at();

-- Same function as before, plus sensitivities in the list of what to watch.
create or replace function public.log_changes()
returns trigger language plpgsql security definer
set search_path = public
as $$
declare
  o jsonb; n jsonb; k text; watch text[];
begin
  if tg_table_name = 'interventions' then
    watch := array['name','type','dose_amount','dose_unit','dose_note','doses_per_day','days','times','start_date','end_date','status','intensity','archived_at'];
  elsif tg_table_name = 'foods' then
    watch := array['name','kind','size','category','status','confidence','archived_at'];
  elsif tg_table_name = 'measures' then
    watch := array['name','higher_better','archived_at'];
  elsif tg_table_name in ('symptoms','sensitivities') then
    watch := array['name','archived_at'];
  end if;

  if tg_op = 'INSERT' then
    n := to_jsonb(new);
    insert into public.change_log (user_id, tbl, row_id, name, action, new_value)
    values (new.user_id, tg_table_name, new.id, n->>'name', 'added', n - 'user_id' - 'updated_at');
    return new;
  elsif tg_op = 'DELETE' then
    if not exists (select 1 from auth.users u where u.id = old.user_id) then
      return old;  -- the account itself is being erased
    end if;
    o := to_jsonb(old);
    insert into public.change_log (user_id, tbl, row_id, name, action, old_value)
    values (old.user_id, tg_table_name, old.id, coalesce(o->>'name', o->>'date'), 'removed', o - 'user_id');
    return old;
  else
    o := to_jsonb(old); n := to_jsonb(new);
    foreach k in array watch loop
      if (o->k) is distinct from (n->k) then
        insert into public.change_log (user_id, tbl, row_id, name, action, field, old_value, new_value)
        values (new.user_id, tg_table_name, new.id, n->>'name', 'changed', k, o->k, n->k);
      end if;
    end loop;
    return new;
  end if;
end $$;

create trigger t_log_sensitivities after insert or update or delete on public.sensitivities
  for each row execute function public.log_changes();
