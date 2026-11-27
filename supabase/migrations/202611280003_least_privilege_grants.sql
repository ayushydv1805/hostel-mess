-- Least-privilege table grants. RLS remains the row-level authorization layer.
revoke all on table
  public.hostels,
  public.mess_admins,
  public.weekly_menus,
  public.menu_items,
  public.mess_timings,
  public.notices
from anon, authenticated;

grant select on table
  public.hostels,
  public.weekly_menus,
  public.menu_items,
  public.mess_timings,
  public.notices
to anon, authenticated;

grant select on table public.mess_admins to authenticated;

grant insert, update, delete on table
  public.hostels,
  public.weekly_menus,
  public.menu_items,
  public.mess_timings,
  public.notices
to authenticated;

-- Public menu posters are read using the public bucket URL. Students do not
-- need object-table write/list access. Admin writes remain constrained by RLS.
revoke all on table storage.objects from anon, authenticated;
grant select on table storage.objects to anon, authenticated;
grant insert, update, delete on table storage.objects to authenticated;
