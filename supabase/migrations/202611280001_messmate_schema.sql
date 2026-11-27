-- MessMate shared hostel mess backend.
-- Public data is read-only for students. Admin writes are restricted to users
-- explicitly listed in public.mess_admins (managed from the Supabase dashboard).

create table if not exists public.hostels (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.mess_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.weekly_menus (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references public.hostels(id) on delete cascade,
  week_start date not null,
  image_path text,
  image_name text,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (hostel_id, week_start)
);

create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references public.hostels(id) on delete cascade,
  week_start date not null,
  day_of_week smallint not null check (day_of_week between 1 and 7),
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'snacks', 'dinner')),
  items text not null default '',
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (hostel_id, week_start, day_of_week, meal_type)
);

create table if not exists public.mess_timings (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references public.hostels(id) on delete cascade,
  schedule_type text not null check (schedule_type in ('normal', 'holiday')),
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'snacks', 'dinner')),
  start_time time not null,
  end_time time not null,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (hostel_id, schedule_type, meal_type),
  check (end_time > start_time)
);

create table if not exists public.notices (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references public.hostels(id) on delete cascade,
  message text not null check (length(trim(message)) between 1 and 1000),
  active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists menu_items_week_idx on public.menu_items (hostel_id, week_start);
create index if not exists mess_timings_hostel_idx on public.mess_timings (hostel_id, schedule_type);
create index if not exists notices_hostel_created_idx on public.notices (hostel_id, created_at desc);

alter table public.hostels enable row level security;
alter table public.mess_admins enable row level security;
alter table public.weekly_menus enable row level security;
alter table public.menu_items enable row level security;
alter table public.mess_timings enable row level security;
alter table public.notices enable row level security;

drop policy if exists "Active hostels are readable" on public.hostels;
create policy "Active hostels are readable" on public.hostels
  for select to anon, authenticated using (is_active);

drop policy if exists "Mess admins can manage hostels" on public.hostels;
create policy "Mess admins can manage hostels" on public.hostels
  for all to authenticated
  using (exists (select 1 from public.mess_admins a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.mess_admins a where a.user_id = (select auth.uid())));

drop policy if exists "Users can read their own mess admin row" on public.mess_admins;
create policy "Users can read their own mess admin row" on public.mess_admins
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "Weekly menus are publicly readable" on public.weekly_menus;
create policy "Weekly menus are publicly readable" on public.weekly_menus
  for select to anon, authenticated using (true);

drop policy if exists "Mess admins can insert weekly menus" on public.weekly_menus;
create policy "Mess admins can insert weekly menus" on public.weekly_menus
  for insert to authenticated with check (exists (select 1 from public.mess_admins a where a.user_id = (select auth.uid())));

drop policy if exists "Mess admins can update weekly menus" on public.weekly_menus;
create policy "Mess admins can update weekly menus" on public.weekly_menus
  for update to authenticated
  using (exists (select 1 from public.mess_admins a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.mess_admins a where a.user_id = (select auth.uid())));

drop policy if exists "Mess admins can delete weekly menus" on public.weekly_menus;
create policy "Mess admins can delete weekly menus" on public.weekly_menus
  for delete to authenticated using (exists (select 1 from public.mess_admins a where a.user_id = (select auth.uid())));

drop policy if exists "Menu items are publicly readable" on public.menu_items;
create policy "Menu items are publicly readable" on public.menu_items
  for select to anon, authenticated using (true);

drop policy if exists "Mess admins can insert menu items" on public.menu_items;
create policy "Mess admins can insert menu items" on public.menu_items
  for insert to authenticated with check (exists (select 1 from public.mess_admins a where a.user_id = (select auth.uid())));

drop policy if exists "Mess admins can update menu items" on public.menu_items;
create policy "Mess admins can update menu items" on public.menu_items
  for update to authenticated
  using (exists (select 1 from public.mess_admins a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.mess_admins a where a.user_id = (select auth.uid())));

drop policy if exists "Mess admins can delete menu items" on public.menu_items;
create policy "Mess admins can delete menu items" on public.menu_items
  for delete to authenticated using (exists (select 1 from public.mess_admins a where a.user_id = (select auth.uid())));

drop policy if exists "Mess timings are publicly readable" on public.mess_timings;
create policy "Mess timings are publicly readable" on public.mess_timings
  for select to anon, authenticated using (true);

drop policy if exists "Mess admins can insert timings" on public.mess_timings;
create policy "Mess admins can insert timings" on public.mess_timings
  for insert to authenticated with check (exists (select 1 from public.mess_admins a where a.user_id = (select auth.uid())));

drop policy if exists "Mess admins can update timings" on public.mess_timings;
create policy "Mess admins can update timings" on public.mess_timings
  for update to authenticated
  using (exists (select 1 from public.mess_admins a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.mess_admins a where a.user_id = (select auth.uid())));

drop policy if exists "Mess admins can delete timings" on public.mess_timings;
create policy "Mess admins can delete timings" on public.mess_timings
  for delete to authenticated using (exists (select 1 from public.mess_admins a where a.user_id = (select auth.uid())));

drop policy if exists "Active notices are publicly readable" on public.notices;
create policy "Active notices are publicly readable" on public.notices
  for select to anon, authenticated using (active);

drop policy if exists "Mess admins can insert notices" on public.notices;
create policy "Mess admins can insert notices" on public.notices
  for insert to authenticated with check (exists (select 1 from public.mess_admins a where a.user_id = (select auth.uid())));

drop policy if exists "Mess admins can update notices" on public.notices;
create policy "Mess admins can update notices" on public.notices
  for update to authenticated
  using (exists (select 1 from public.mess_admins a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.mess_admins a where a.user_id = (select auth.uid())));

drop policy if exists "Mess admins can delete notices" on public.notices;
create policy "Mess admins can delete notices" on public.notices
  for delete to authenticated using (exists (select 1 from public.mess_admins a where a.user_id = (select auth.uid())));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mess-menus', 'mess-menus', true, 12582912, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Mess admins can upload menu posters" on storage.objects;
create policy "Mess admins can upload menu posters" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'mess-menus'
    and exists (select 1 from public.mess_admins a where a.user_id = (select auth.uid()))
  );

drop policy if exists "Mess admins can view menu storage objects" on storage.objects;
create policy "Mess admins can view menu storage objects" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'mess-menus'
    and exists (select 1 from public.mess_admins a where a.user_id = (select auth.uid()))
  );

drop policy if exists "Mess admins can delete menu posters" on storage.objects;
create policy "Mess admins can delete menu posters" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'mess-menus'
    and exists (select 1 from public.mess_admins a where a.user_id = (select auth.uid()))
  );

insert into public.hostels (name, slug)
values ('Main Hostel', 'main-hostel')
on conflict (slug) do nothing;

insert into public.mess_timings (hostel_id, schedule_type, meal_type, start_time, end_time)
select h.id, v.schedule_type, v.meal_type, v.start_time::time, v.end_time::time
from public.hostels h
cross join (values
  ('normal', 'breakfast', '07:30', '09:00'),
  ('normal', 'lunch', '12:30', '14:00'),
  ('normal', 'snacks', '16:30', '17:30'),
  ('normal', 'dinner', '19:30', '21:00'),
  ('holiday', 'breakfast', '08:00', '09:30'),
  ('holiday', 'lunch', '13:00', '14:30'),
  ('holiday', 'snacks', '17:00', '18:00'),
  ('holiday', 'dinner', '20:00', '21:30')
) as v(schedule_type, meal_type, start_time, end_time)
where h.slug = 'main-hostel'
on conflict (hostel_id, schedule_type, meal_type) do nothing;

do $$
declare
  table_name text;
begin
  foreach table_name in array array['hostels', 'weekly_menus', 'menu_items', 'mess_timings', 'notices']
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = table_name
    ) then
      execute format('alter publication supabase_realtime add table public.%I', table_name);
    end if;
  end loop;
end $$;

-- Explicit Data API grants. RLS below remains the row-level authorization layer.
grant usage on schema public to anon, authenticated;
grant select on public.hostels, public.weekly_menus, public.menu_items, public.mess_timings, public.notices to anon, authenticated;
grant select on public.mess_admins to authenticated;
grant insert, update, delete on public.hostels, public.weekly_menus, public.menu_items, public.mess_timings, public.notices to authenticated;
grant insert, select, update, delete on storage.objects to authenticated;
