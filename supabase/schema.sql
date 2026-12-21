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

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.foods (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null default 'אחר',
  calories_per_100g numeric(10, 2) not null default 0,
  protein_per_100g numeric(10, 2) not null default 0,
  carbs_per_100g numeric(10, 2) not null default 0,
  fat_per_100g numeric(10, 2) not null default 0,
  fiber_per_100g numeric(10, 2) not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint foods_name_not_blank check (btrim(name) <> ''),
  constraint foods_category_not_blank check (btrim(category) <> ''),
  constraint foods_calories_not_negative check (calories_per_100g >= 0),
  constraint foods_protein_not_negative check (protein_per_100g >= 0),
  constraint foods_carbs_not_negative check (carbs_per_100g >= 0),
  constraint foods_fat_not_negative check (fat_per_100g >= 0),
  constraint foods_fiber_not_negative check (fiber_per_100g >= 0)
);

create unique index if not exists foods_unique_lower_name_idx
  on public.foods (lower(btrim(name)));

create index if not exists foods_category_idx
  on public.foods(category);

create index if not exists foods_active_name_idx
  on public.foods(is_active, lower(btrim(name)));

grant select on public.admin_users to authenticated;
grant select, insert, update, delete on public.foods to authenticated;

alter table public.admin_users enable row level security;
alter table public.foods enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = auth.uid()
  );
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

drop policy if exists "Users can view their own admin status" on public.admin_users;
create policy "Users can view their own admin status" on public.admin_users
  for select
  using (auth.uid() = user_id);

drop policy if exists "Admins can view all admin users" on public.admin_users;
create policy "Admins can view all admin users" on public.admin_users
  for select
  using (public.is_admin());

drop policy if exists "Admins can add admin users" on public.admin_users;
create policy "Admins can add admin users" on public.admin_users
  for insert
  with check (public.is_admin());

drop policy if exists "Admins can remove admin users" on public.admin_users;
create policy "Admins can remove admin users" on public.admin_users
  for delete
  using (public.is_admin());

drop policy if exists "Authenticated users read active foods" on public.foods;
create policy "Authenticated users read active foods" on public.foods
  for select
  using (is_active = true or public.is_admin());

drop policy if exists "Admins add foods" on public.foods;
create policy "Admins add foods" on public.foods
  for insert
  with check (public.is_admin());

drop policy if exists "Admins update foods" on public.foods;
create policy "Admins update foods" on public.foods
  for update
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins delete foods" on public.foods;
create policy "Admins delete foods" on public.foods
  for delete
  using (public.is_admin());

alter table public.nutrition_entries
  add column if not exists food_id uuid references public.foods(id) on delete set null;

alter table public.nutrition_entries
  add column if not exists grams numeric(10, 2);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'nutrition_entries_grams_not_negative'
      and conrelid = 'public.nutrition_entries'::regclass
  ) then
    alter table public.nutrition_entries
      add constraint nutrition_entries_grams_not_negative
      check (grams is null or grams > 0);
  end if;
end;
$$;

create index if not exists nutrition_entries_food_id_idx
  on public.nutrition_entries(food_id);

create table if not exists public.nutrition_entry_items (
  id uuid primary key default gen_random_uuid(),
  nutrition_entry_id uuid not null
    references public.nutrition_entries(id) on delete cascade,
  food_id uuid references public.foods(id) on delete set null,
  name text not null,
  grams numeric(10, 2) not null,
  calories numeric(10, 2) not null default 0,
  protein numeric(10, 2) not null default 0,
  carbs numeric(10, 2) not null default 0,
  fat numeric(10, 2) not null default 0,
  fiber numeric(10, 2) not null default 0,
  created_at timestamptz not null default now(),
  constraint nutrition_entry_items_name_not_blank check (btrim(name) <> ''),
  constraint nutrition_entry_items_grams_positive check (grams > 0),
  constraint nutrition_entry_items_calories_not_negative check (calories >= 0),
  constraint nutrition_entry_items_protein_not_negative check (protein >= 0),
  constraint nutrition_entry_items_carbs_not_negative check (carbs >= 0),
  constraint nutrition_entry_items_fat_not_negative check (fat >= 0),
  constraint nutrition_entry_items_fiber_not_negative check (fiber >= 0)
);

create index if not exists nutrition_entry_items_entry_id_idx
  on public.nutrition_entry_items(nutrition_entry_id);

create index if not exists nutrition_entry_items_food_id_idx
  on public.nutrition_entry_items(food_id);

create table if not exists public.meal_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint meal_templates_name_not_blank check (btrim(name) <> '')
);

create table if not exists public.meal_template_items (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null
    references public.meal_templates(id) on delete cascade,
  food_id uuid references public.foods(id) on delete set null,
  name text not null,
  grams numeric(10, 2) not null,
  calories numeric(10, 2) not null default 0,
  protein numeric(10, 2) not null default 0,
  carbs numeric(10, 2) not null default 0,
  fat numeric(10, 2) not null default 0,
  fiber numeric(10, 2) not null default 0,
  created_at timestamptz not null default now(),
  constraint meal_template_items_name_not_blank check (btrim(name) <> ''),
  constraint meal_template_items_grams_positive check (grams > 0),
  constraint meal_template_items_calories_not_negative check (calories >= 0),
  constraint meal_template_items_protein_not_negative check (protein >= 0),
  constraint meal_template_items_carbs_not_negative check (carbs >= 0),
  constraint meal_template_items_fat_not_negative check (fat >= 0),
  constraint meal_template_items_fiber_not_negative check (fiber >= 0)
);

create index if not exists meal_templates_user_name_idx
  on public.meal_templates(user_id, lower(btrim(name)));

create index if not exists meal_template_items_template_id_idx
  on public.meal_template_items(template_id);

create index if not exists meal_template_items_food_id_idx
  on public.meal_template_items(food_id);

grant select, insert, update, delete on public.meal_templates to authenticated;
grant select, insert, update, delete on public.meal_template_items to authenticated;

alter table public.meal_templates enable row level security;
alter table public.meal_template_items enable row level security;

drop policy if exists "Users manage their meal templates" on public.meal_templates;
create policy "Users manage their meal templates"
  on public.meal_templates
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage their meal template items" on public.meal_template_items;
create policy "Users manage their meal template items"
  on public.meal_template_items
  for all
  using (
    exists (
      select 1
      from public.meal_templates
      where public.meal_templates.id =
        public.meal_template_items.template_id
        and public.meal_templates.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.meal_templates
      where public.meal_templates.id =
        public.meal_template_items.template_id
        and public.meal_templates.user_id = auth.uid()
    )
  );

alter table public.profiles
  add column if not exists water_target_ml integer not null default 2500;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_water_target_positive'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_water_target_positive
      check (water_target_ml > 0);
  end if;
end;
$$;

create table if not exists public.water_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  timestamp timestamptz not null,
  amount_ml integer not null,
  created_at timestamptz not null default now(),
  constraint water_entries_amount_positive check (amount_ml > 0)
);

create index if not exists water_entries_user_date_idx
  on public.water_entries(user_id, date);

create index if not exists water_entries_user_timestamp_idx
  on public.water_entries(user_id, timestamp desc);

grant select, insert, update, delete on public.water_entries to authenticated;

alter table public.water_entries enable row level security;

drop policy if exists "Users manage their water entries" on public.water_entries;
create policy "Users manage their water entries"
  on public.water_entries
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update, delete on public.nutrition_entry_items to authenticated;

alter table public.nutrition_entry_items enable row level security;

drop policy if exists "Users manage their nutrition entry items" on public.nutrition_entry_items;
create policy "Users manage their nutrition entry items"
  on public.nutrition_entry_items
  for all
  using (
    exists (
      select 1
      from public.nutrition_entries
      where public.nutrition_entries.id =
        public.nutrition_entry_items.nutrition_entry_id
        and public.nutrition_entries.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.nutrition_entries
      where public.nutrition_entries.id =
        public.nutrition_entry_items.nutrition_entry_id
        and public.nutrition_entries.user_id = auth.uid()
    )
  );

create table if not exists public.medication_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  item_type text not null,
  dosage text not null,
  frequency text not null,
  interval_days integer not null default 1,
  weekdays integer[] not null default '{}',
  doses_per_day integer not null default 1,
  dose_times text[] not null default '{}',
  start_date date,
  end_date date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint medication_items_name_not_blank check (btrim(name) <> ''),
  constraint medication_items_dosage_not_blank check (btrim(dosage) <> ''),
  constraint medication_items_valid_type check (item_type in ('supplement', 'medicine')),
  constraint medication_items_valid_frequency check (frequency in ('daily', 'interval', 'weekly')),
  constraint medication_items_valid_interval check (interval_days >= 1),
  constraint medication_items_valid_doses check (doses_per_day >= 1 and doses_per_day <= 12),
  constraint medication_items_valid_dates check (start_date is null or end_date is null or end_date >= start_date)
);

create table if not exists public.medication_intakes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id uuid references public.medication_items(id) on delete set null,
  name_snapshot text not null,
  item_type_snapshot text not null,
  dosage_snapshot text not null,
  date date not null,
  dose_index integer not null,
  timestamp timestamptz not null,
  created_at timestamptz not null default now(),
  constraint medication_intakes_valid_index check (dose_index >= 0),
  constraint medication_intakes_unique
    unique (user_id, item_id, date, dose_index)
);

create index if not exists medication_items_user_active_idx
  on public.medication_items(user_id, is_active);

create index if not exists medication_intakes_user_date_idx
  on public.medication_intakes(user_id, date);

create index if not exists medication_intakes_item_idx
  on public.medication_intakes(item_id);

grant select, insert, update, delete on public.medication_items to authenticated;
grant select, insert, update, delete on public.medication_intakes to authenticated;

alter table public.medication_items enable row level security;
alter table public.medication_intakes enable row level security;

drop policy if exists "Users manage their medication items" on public.medication_items;
create policy "Users manage their medication items"
  on public.medication_items
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage their medication intakes" on public.medication_intakes;
create policy "Users manage their medication intakes"
  on public.medication_intakes
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
