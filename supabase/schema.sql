create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  user_name text,
  goal text not null default 'עלייה במסת שריר',
  cal_target integer not null default 2200,
  prot_target integer not null default 140,
  carbs_target integer not null default 220,
  fat_target integer not null default 70,
  fiber_target integer not null default 30,
  sheet_url text,
  sync_token text,
  auto_sync boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  timestamp timestamptz not null,
  type text not null,
  location text,
  name text not null,
  unit text,
  value numeric,
  sets integer,
  reps integer,
  distance numeric,
  duration numeric,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.favorite_meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  calories integer not null default 0,
  protein numeric not null default 0,
  carbs numeric not null default 0,
  fat numeric not null default 0,
  fiber numeric not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.nutrition_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  timestamp timestamptz not null,
  name text not null,
  calories integer not null default 0,
  protein numeric not null default 0,
  carbs numeric not null default 0,
  fat numeric not null default 0,
  fiber numeric not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.weight_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  timestamp timestamptz not null,
  weight numeric not null,
  created_at timestamptz not null default now()
);

create table if not exists public.exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  category text not null default 'מותאם אישית',
  created_at timestamptz not null default now(),
  constraint exercises_unique_user_name unique (user_id, name)
);

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.workouts to authenticated;
grant select, insert, update, delete on public.favorite_meals to authenticated;
grant select, insert, update, delete on public.nutrition_entries to authenticated;
grant select, insert, update, delete on public.weight_entries to authenticated;
grant select, insert, update, delete on public.exercises to authenticated;

create index if not exists workouts_user_date_idx on public.workouts(user_id, date);
create index if not exists nutrition_user_date_idx on public.nutrition_entries(user_id, date);
create index if not exists weight_user_date_idx on public.weight_entries(user_id, date);
create index if not exists exercises_user_name_idx on public.exercises(user_id, name);

alter table public.profiles enable row level security;
alter table public.workouts enable row level security;
alter table public.favorite_meals enable row level security;
alter table public.nutrition_entries enable row level security;
alter table public.weight_entries enable row level security;
alter table public.exercises enable row level security;

drop policy if exists "Users manage their profile" on public.profiles;
create policy "Users manage their profile" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "Users manage their workouts" on public.workouts;
create policy "Users manage their workouts" on public.workouts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage their favorite meals" on public.favorite_meals;
create policy "Users manage their favorite meals" on public.favorite_meals
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage their nutrition" on public.nutrition_entries;
create policy "Users manage their nutrition" on public.nutrition_entries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage their weights" on public.weight_entries;
create policy "Users manage their weights" on public.weight_entries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage their exercises" on public.exercises;
create policy "Users manage their exercises" on public.exercises
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id)
  values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
