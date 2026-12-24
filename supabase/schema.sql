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

create table if not exists public.base_exercises (
  id text primary key,
  name text not null,
  primary_muscle_group text not null,
  secondary_muscle_groups text[] not null default '{}',
  movement_pattern text not null,
  attributes jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint base_exercises_name_not_blank check (btrim(name) <> '')
);

create table if not exists public.exercise_configurations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  base_exercise_id text references public.base_exercises(id),
  equipment text,
  base text,
  grip text,
  position text,
  execution text,
  custom_name text,
  is_custom boolean not null default false,
  custom_category text,
  measurement_type text not null default 'reps',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint exercise_configurations_name_optional
    check (custom_name is null or btrim(custom_name) <> ''),
  constraint exercise_configurations_custom_fields
    check (
      (is_custom = false and base_exercise_id is not null)
      or
      (is_custom = true and btrim(coalesce(custom_name, '')) <> '' and base_exercise_id is null)
    ),
  constraint exercise_configurations_measurement_type
    check (measurement_type in ('reps', 'time'))
);

alter table public.exercise_configurations
  drop column if exists is_favorite;

alter table public.exercise_configurations
  alter column base_exercise_id drop not null;

alter table public.exercise_configurations
  add column if not exists is_custom boolean not null default false,
  add column if not exists custom_category text,
  add column if not exists measurement_type text not null default 'reps';

alter table public.exercise_configurations
  drop constraint if exists exercise_configurations_custom_fields;
alter table public.exercise_configurations
  add constraint exercise_configurations_custom_fields
    check (
      (is_custom = false and base_exercise_id is not null)
      or
      (is_custom = true and btrim(coalesce(custom_name, '')) <> '' and base_exercise_id is null)
    );

alter table public.exercise_configurations
  drop constraint if exists exercise_configurations_measurement_type;
alter table public.exercise_configurations
  add constraint exercise_configurations_measurement_type
    check (measurement_type in ('reps', 'time'));

create table if not exists public.workout_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workout_templates_name_not_blank check (btrim(name) <> '')
);

create table if not exists public.workout_blocks (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.workout_templates(id) on delete cascade,
  block_type text not null,
  position integer not null,
  rounds integer not null default 1,
  rest_between_exercises_seconds integer not null default 0,
  rest_between_rounds_seconds integer not null default 0,
  rest_between_blocks_seconds integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workout_blocks_valid_type
    check (block_type in ('straight', 'circuit', 'superset')),
  constraint workout_blocks_valid_position check (position >= 0),
  constraint workout_blocks_valid_rounds check (rounds >= 1),
  constraint workout_blocks_valid_rests
    check (
        rest_between_exercises_seconds >= 0
        and rest_between_rounds_seconds >= 0
        and rest_between_blocks_seconds >= 0
    )
);

create unique index if not exists workout_blocks_template_position_idx
  on public.workout_blocks(template_id, position);

create table if not exists public.block_exercises (
  id uuid primary key default gen_random_uuid(),
  block_id uuid not null references public.workout_blocks(id) on delete cascade,
  configuration_id uuid not null references public.exercise_configurations(id) on delete cascade,
  position integer not null,
  target_sets integer,
  target_reps integer,
  target_time_seconds integer,
  target_weight numeric,
  rest_between_sets_seconds integer not null default 0,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint block_exercises_valid_position check (position >= 0),
  constraint block_exercises_valid_targets
    check (
        (target_sets is null or target_sets >= 1)
        and (target_reps is null or target_reps >= 0)
        and (target_time_seconds is null or target_time_seconds >= 0)
        and (target_weight is null or target_weight >= 0)
        and rest_between_sets_seconds >= 0
    )
);

create unique index if not exists block_exercises_block_position_idx
  on public.block_exercises(block_id, position);

do $$
declare
  constraint_record record;
begin
  for constraint_record in
    select con.conname
    from pg_constraint con
    where con.conrelid = 'public.block_exercises'::regclass
      and con.confrelid = 'public.exercise_configurations'::regclass
  loop
    execute format(
      'alter table public.block_exercises drop constraint %I',
      constraint_record.conname
    );
  end loop;

  alter table public.block_exercises
    add constraint block_exercises_configuration_id_fkey
    foreign key (configuration_id)
    references public.exercise_configurations(id)
    on delete cascade;
end;
$$;

create table if not exists public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  template_id uuid references public.workout_templates(id) on delete set null,
  name_snapshot text not null,
  structure_snapshot jsonb not null default '{}'::jsonb,
  started_at timestamptz not null,
  ended_at timestamptz,
  status text not null default 'in_progress',
  created_at timestamptz not null default now(),
  constraint workout_sessions_valid_status
    check (status in ('in_progress', 'completed', 'cancelled')),
  constraint workout_sessions_valid_times
    check (ended_at is null or ended_at >= started_at)
);

create table if not exists public.performed_sets (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  block_id uuid references public.workout_blocks(id) on delete set null,
  block_exercise_id uuid references public.block_exercises(id) on delete set null,
  configuration_id uuid references public.exercise_configurations(id) on delete set null,
  round_number integer,
  set_number integer,
  actual_reps integer,
  actual_time_seconds integer,
  actual_weight numeric,
  status text not null default 'completed',
  notes text not null default '',
  difficulty integer,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint performed_sets_valid_numbers
    check (
        (round_number is null or round_number >= 1)
        and (set_number is null or set_number >= 1)
        and (actual_reps is null or actual_reps >= 0)
        and (actual_time_seconds is null or actual_time_seconds >= 0)
        and (actual_weight is null or actual_weight >= 0)
    ),
  constraint performed_sets_valid_status
    check (status in ('completed', 'skipped'))
);

alter table public.performed_sets
  add column if not exists difficulty integer;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'performed_sets_valid_difficulty'
      and conrelid = 'public.performed_sets'::regclass
  ) then
    alter table public.performed_sets
      add constraint performed_sets_valid_difficulty
      check (difficulty is null or (difficulty >= 1 and difficulty <= 5));
  end if;
end;
$$;

alter table public.workouts
  add column if not exists base_exercise_id text references public.base_exercises(id) on delete set null;

alter table public.workouts
  add column if not exists configuration_id uuid references public.exercise_configurations(id) on delete set null;

alter table public.workouts
  add column if not exists configuration_snapshot jsonb;

alter table public.workouts
  add column if not exists is_legacy boolean not null default false;

create index if not exists workouts_base_exercise_idx
  on public.workouts(base_exercise_id);

create index if not exists workouts_configuration_idx
  on public.workouts(configuration_id);

-- Merge existing configurations that differ only by custom_name.
do $$
declare
  table_record record;
begin
  drop table if exists pg_temp.exercise_configuration_merge_map;
  create temp table exercise_configuration_merge_map (
    duplicate_id uuid primary key,
    keep_id uuid not null
  ) on commit drop;

  insert into exercise_configuration_merge_map (duplicate_id, keep_id)
  with ranked as (
    select
      id,
      first_value(id) over (
        partition by
          user_id,
          base_exercise_id,
          coalesce(equipment, ''),
          coalesce(base, ''),
          coalesce(grip, ''),
          coalesce(position, ''),
          coalesce(execution, '')
        order by created_at, id
      ) as keep_id
    from public.exercise_configurations
  )
  select id, keep_id
  from ranked
  where id <> keep_id;

  for table_record in
    select table_name
    from information_schema.columns
    where table_schema = 'public'
      and column_name = 'configuration_id'
      and table_name in (
        'block_exercises',
        'performed_sets',
        'workout_sessions',
        'workouts'
      )
  loop
    execute format(
      'update public.%I as target
       set configuration_id = merge_map.keep_id
       from pg_temp.exercise_configuration_merge_map as merge_map
       where target.configuration_id = merge_map.duplicate_id',
      table_record.table_name
    );
  end loop;

  delete from public.exercise_configurations as configuration
  using exercise_configuration_merge_map as merge_map
  where configuration.id = merge_map.duplicate_id;
end;
$$;

drop index if exists public.exercise_configurations_unique_variant_idx;
create unique index exercise_configurations_unique_variant_idx
  on public.exercise_configurations (
    user_id,
    base_exercise_id,
    coalesce(equipment, ''),
    coalesce(base, ''),
    coalesce(grip, ''),
    coalesce(position, ''),
    coalesce(execution, '')
  );

create unique index if not exists exercise_configurations_unique_custom_idx
  on public.exercise_configurations (
    user_id,
    custom_name,
    coalesce(custom_category, ''),
    measurement_type
  )
  where is_custom = true;

grant select on public.base_exercises to authenticated;
grant select, insert, update, delete on public.exercise_configurations to authenticated;
grant select, insert, update, delete on public.workout_templates to authenticated;
grant select, insert, update, delete on public.workout_blocks to authenticated;
grant select, insert, update, delete on public.block_exercises to authenticated;
grant select, insert, update, delete on public.workout_sessions to authenticated;
grant select, insert, update, delete on public.performed_sets to authenticated;

alter table public.base_exercises enable row level security;
alter table public.exercise_configurations enable row level security;
alter table public.workout_templates enable row level security;
alter table public.workout_blocks enable row level security;
alter table public.block_exercises enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.performed_sets enable row level security;

drop policy if exists "Authenticated users read base exercises" on public.base_exercises;
create policy "Authenticated users read base exercises"
  on public.base_exercises
  for select
  using (is_active = true);

drop policy if exists "Users manage their exercise configurations" on public.exercise_configurations;
create policy "Users manage their exercise configurations"
  on public.exercise_configurations
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage their workout templates" on public.workout_templates;
create policy "Users manage their workout templates"
  on public.workout_templates
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage their workout blocks" on public.workout_blocks;
create policy "Users manage their workout blocks"
  on public.workout_blocks
  for all
  using (
    exists (
        select 1
        from public.workout_templates
        where public.workout_templates.id = public.workout_blocks.template_id
          and public.workout_templates.user_id = auth.uid()
    )
  )
  with check (
    exists (
        select 1
        from public.workout_templates
        where public.workout_templates.id = public.workout_blocks.template_id
          and public.workout_templates.user_id = auth.uid()
    )
  );

drop policy if exists "Users manage their block exercises" on public.block_exercises;
create policy "Users manage their block exercises"
  on public.block_exercises
  for all
  using (
    exists (
        select 1
        from public.workout_blocks
        join public.workout_templates
          on public.workout_templates.id = public.workout_blocks.template_id
        where public.workout_blocks.id = public.block_exercises.block_id
          and public.workout_templates.user_id = auth.uid()
    )
  )
  with check (
    exists (
        select 1
        from public.workout_blocks
        join public.workout_templates
          on public.workout_templates.id = public.workout_blocks.template_id
        where public.workout_blocks.id = public.block_exercises.block_id
          and public.workout_templates.user_id = auth.uid()
    )
  );

drop policy if exists "Users manage their workout sessions" on public.workout_sessions;
create policy "Users manage their workout sessions"
  on public.workout_sessions
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage their performed sets" on public.performed_sets;
create policy "Users manage their performed sets"
  on public.performed_sets
  for all
  using (
    exists (
        select 1
        from public.workout_sessions
        where public.workout_sessions.id = public.performed_sets.session_id
          and public.workout_sessions.user_id = auth.uid()
    )
  )
  with check (
    exists (
        select 1
        from public.workout_sessions
        where public.workout_sessions.id = public.performed_sets.session_id
          and public.workout_sessions.user_id = auth.uid()
    )
  );

insert into public.base_exercises (
  id, name, primary_muscle_group, secondary_muscle_groups, movement_pattern, attributes
) values
  ('builtin-squat', 'סקוואט', 'רגליים', array['ישבן','מותניים'], 'דחיפה בפלג גוף תחתון', '{"equipment":["משקל גוף","מוט","משקולות יד","קטלבל","גומייה","מכונה"],"base":["רצפה יציבה","בוסו"],"position":["עמידה"],"execution":["דו-צדדי","חד-צדדי"]}'::jsonb),
  ('builtin-bench-press', 'לחיצת חזה', 'חזה', array['יד אחורית','כתפיים'], 'דחיפה בפלג גוף עליון', '{"equipment":["מוט","משקולות יד","מכונה","כבלים"],"base":["ספסל שטוח","ספסל בשיפוע חיובי","ספסל בשיפוע שלילי"],"grip":["רגילה","צרה","רחבה","ניטרלית"],"position":["שכיבה"],"execution":["דו-צדדי"]}'::jsonb),
  ('builtin-deadlift', 'דדליפט', 'גב', array['ישבן','מותניים'], 'משיכה / ציר ירך בפלג גוף תחתון', '{"equipment":["מוט","משקולות יד","קטלבל","מכונה"],"base":["רצפה יציבה"],"grip":["רגילה","הפוכה","ניטרלית"],"position":["עמידה"],"execution":["דו-צדדי","חד-צדדי"]}'::jsonb),
  ('builtin-pull-up', 'מתח', 'גב', array['יד קדמית'], 'משיכה בפלג גוף עליון', '{"equipment":["משקל גוף","משקולות יד"],"base":["רצפה יציבה"],"grip":["רגילה","רחבה","ניטרלית","הפוכה"],"position":["עמידה"],"execution":["דו-צדדי"]}'::jsonb),
  ('builtin-row', 'חתירה', 'גב', array['יד קדמית'], 'משיכה בפלג גוף עליון', '{"equipment":["מוט","משקולות יד","מכונה","כבלים","גומייה"],"base":["רצפה יציבה","ספסל שטוח"],"grip":["רגילה","צרה","רחבה","ניטרלית"],"position":["עמידה","ישיבה"],"execution":["דו-צדדי","חד-צדדי"]}'::jsonb),
  ('builtin-shoulder-press', 'לחיצת כתפיים', 'כתפיים', array['יד אחורית'], 'דחיפה בפלג גוף עליון', '{"equipment":["מוט","משקולות יד","מכונה","כבלים"],"base":["רצפה יציבה","ספסל שטוח"],"grip":["רגילה","ניטרלית"],"position":["עמידה","ישיבה"],"execution":["דו-צדדי"]}'::jsonb),
  ('builtin-lunge', 'מכרעים', 'רגליים', array['ישבן'], 'דחיפה בפלג גוף תחתון', '{"equipment":["משקל גוף","משקולות יד","מוט","קטלבל"],"base":["רצפה יציבה","בוסו"],"position":["עמידה"],"execution":["דו-צדדי","חד-צדדי","לסירוגין"]}'::jsonb),
  ('builtin-leg-press', 'לחיצת רגליים', 'רגליים', array['ישבן'], 'דחיפה בפלג גוף תחתון', '{"equipment":["מכונה"],"base":["רצפה יציבה"],"position":["ישיבה"],"execution":["דו-צדדי","חד-צדדי"]}'::jsonb),
  ('builtin-leg-curl', 'כפיפת ברכיים', 'רגליים', array[]::text[], 'משיכה / ציר ירך בפלג גוף תחתון', '{"equipment":["מכונה"],"base":["רצפה יציבה","ספסל שטוח"],"position":["שכיבה","ישיבה"],"execution":["דו-צדדי","חד-צדדי"]}'::jsonb),
  ('builtin-leg-extension', 'הרחקת רגליים', 'רגליים', array[]::text[], 'דחיפה בפלג גוף תחתון', '{"equipment":["מכונה","גומייה"],"base":["רצפה יציבה"],"position":["ישיבה"],"execution":["דו-צדדי","חד-צדדי"]}'::jsonb),
  ('builtin-bicep-curl', 'כפיפת מרפקים', 'זרועות', array['כתפיים'], 'משיכה בפלג גוף עליון', '{"equipment":["מוט","משקולות יד","מכונה","כבלים","גומייה"],"base":["רצפה יציבה","ספסל שטוח"],"grip":["רגילה","רחבה","צרה","ניטרלית"],"position":["עמידה","ישיבה"],"execution":["דו-צדדי","חד-צדדי","לסירוגין"]}'::jsonb),
  ('builtin-tricep-extension', 'פשיטת מרפקים', 'זרועות', array['כתפיים'], 'דחיפה בפלג גוף עליון', '{"equipment":["מוט","משקולות יד","מכונה","כבלים","גומייה"],"base":["רצפה יציבה","ספסל שטוח"],"grip":["רגילה","ניטרלית"],"position":["עמידה","ישיבה"],"execution":["דו-צדדי","חד-צדדי"]}'::jsonb),
  ('builtin-lateral-raise', 'הרחקת כתפיים', 'כתפיים', array[]::text[], 'דחיפה בפלג גוף עליון', '{"equipment":["משקולות יד","כבלים","גומייה"],"base":["רצפה יציבה"],"position":["עמידה","ישיבה"],"execution":["דו-צדדי","חד-צדדי","לסירוגין"]}'::jsonb),
  ('builtin-hip-thrust', 'Hip Thrust', 'ישבן', array['רגליים אחוריות','מותניים'], 'דחיפה בפלג גוף תחתון', '{"equipment":["משקל גוף","מוט","משקולות יד","כבלים","גומייה","מכונה"],"base":["ספסל שטוח","רצפה יציבה","בוסו"],"position":["שכיבה"],"execution":["דו-צדדי","חד-צדדי"]}'::jsonb),
  ('builtin-calf-raise', 'הרמת עקבים', 'רגליים', array[]::text[], 'דחיפה בפלג גוף תחתון', '{"equipment":["משקל גוף","מכונה","מוט","משקולות יד","קטלבל"],"base":["רצפה יציבה","ספסל שטוח"],"position":["עמידה","ישיבה"],"execution":["דו-צדדי","חד-צדדי"]}'::jsonb),
  ('builtin-prone-shoulder-blade-raise', 'הרמת שכמות', 'גב', array['כתפיים'], 'משיכה בפלג גוף עליון', '{"equipment":["משקל גוף","משקולות יד","כבלים","גומייה"],"base":["רצפה יציבה"],"position":["שכיבה"],"execution":["דו-צדדי","חד-צדדי"]}'::jsonb),
  ('builtin-plank', 'פלאנק', 'ליבה', array['כתפיים'], 'ליבה וייצוב', '{"equipment":["משקל גוף"],"base":["רצפה יציבה","בוסו"],"position":["שכיבה"],"execution":["דו-צדדי"]}'::jsonb),
  ('builtin-crunch', 'כפיפות בטן', 'ליבה', array[]::text[], 'ליבה וייצוב', '{"equipment":["משקל גוף","משקולות יד"],"base":["רצפה יציבה","בוסו"],"position":["שכיבה"],"execution":["דו-צדדי"]}'::jsonb),
  ('builtin-bicycle-crunch', 'כפיפות בטן בהצלבה (אופניים)', 'ליבה', array[]::text[], 'ליבה וייצוב', '{"equipment":["משקל גוף"],"base":["רצפה יציבה"],"position":["שכיבה"],"execution":["לסירוגין"]}'::jsonb),
  ('builtin-leg-raise', 'הרמת רגליים', 'ליבה', array['ישבן'], 'ליבה וייצוב', '{"equipment":["משקל גוף"],"base":["רצפה יציבה","ספסל שטוח","בוסו"],"position":["שכיבה","ישיבה"],"execution":["כיפוף הברכיים","רגליים ישרות"]}'::jsonb),
  ('builtin-russian-twist', 'טוויסט רוסי', 'ליבה', array[]::text[], 'ליבה וייצוב', '{"equipment":["משקל גוף","משקולות יד","קטלבל"],"base":["רצפה יציבה"],"position":["ישיבה"],"execution":["דו-צדדי","לסירוגין"]}'::jsonb),
  ('builtin-push-up', 'שכיבות שמיכה', 'חזה', array['יד אחורית','כתפיים','ליבה'], 'דחיפה בפלג גוף עליון', '{"equipment":["משקל גוף"],"base":["רצפה יציבה","שיפוע חיובי","שיפוע שלילי","בוסו"],"grip":["רגילה","רחבה","צרה"],"position":["שכיבה"],"execution":["דו-צדדי"]}'::jsonb),
  ('builtin-dip', 'מקבילים', 'זרועות', array['חזה','כתפיים'], 'דחיפה בפלג גוף עליון', '{"equipment":["משקל גוף","משקולת יד","קטלבל"],"base":["רצפה יציבה"],"grip":["רגילה","ניטרלית"],"position":["עמידה"],"execution":["דו-צדדי"]}'::jsonb)
on conflict (id) do update set
  name = excluded.name,
  primary_muscle_group = excluded.primary_muscle_group,
  secondary_muscle_groups = excluded.secondary_muscle_groups,
  movement_pattern = excluded.movement_pattern,
  attributes = excluded.attributes,
  is_active = true,
  updated_at = now();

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
