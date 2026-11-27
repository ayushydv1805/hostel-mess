-- Avoid overlapping SELECT policies for hostel rows and index FK lookups.
drop policy if exists "Mess admins can manage hostels" on public.hostels;

drop policy if exists "Mess admins can insert hostels" on public.hostels;
create policy "Mess admins can insert hostels" on public.hostels
  for insert to authenticated
  with check (exists (select 1 from public.mess_admins a where a.user_id = (select auth.uid())));

drop policy if exists "Mess admins can update hostels" on public.hostels;
create policy "Mess admins can update hostels" on public.hostels
  for update to authenticated
  using (exists (select 1 from public.mess_admins a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.mess_admins a where a.user_id = (select auth.uid())));

drop policy if exists "Mess admins can delete hostels" on public.hostels;
create policy "Mess admins can delete hostels" on public.hostels
  for delete to authenticated
  using (exists (select 1 from public.mess_admins a where a.user_id = (select auth.uid())));

create index if not exists hostels_created_by_idx on public.hostels (created_by);
create index if not exists weekly_menus_updated_by_idx on public.weekly_menus (updated_by);
create index if not exists menu_items_updated_by_idx on public.menu_items (updated_by);
create index if not exists mess_timings_updated_by_idx on public.mess_timings (updated_by);
create index if not exists notices_created_by_idx on public.notices (created_by);
