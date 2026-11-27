# First mess admin setup

Student pages are public/read-only. Only accounts present in `public.mess_admins` can change menus, timings, hostels or notices.

## Create the first admin account

1. Open the project's [Supabase Authentication Users](https://supabase.com/dashboard/project/xsunvqtezftzprsatckp/auth/users) page.
2. Choose **Add user → Create new user** and enter the admin email and a strong password. Confirm the user if the dashboard offers that option.
3. Copy the new user's **UUID** from the Users table.
4. Open the [Supabase SQL Editor](https://supabase.com/dashboard/project/xsunvqtezftzprsatckp/sql/new) and run this query, replacing the placeholder with that UUID:

```sql
insert into public.mess_admins (user_id)
values ('PASTE-AUTH-USER-UUID-HERE')
on conflict (user_id) do nothing;
```

5. Open [MessMate](https://hostel-mess-ayush0018.vercel.app), choose **Admin login**, and sign in with that email and password.

## Security

- The student experience is public and read-only.
- Admin status is checked both in the app and by Supabase Row Level Security policies.
- Keep public sign-ups disabled unless you intentionally need them.
- Never put a Supabase service-role or secret key in the Vite frontend or in Vercel's `VITE_*` variables. The browser only uses the project URL and publishable key.
- Menu poster images are stored as the original uploaded file in the public `mess-menus` bucket so students can view them without signing in. Only authorized admins can upload or delete poster objects.

## Before sharing with students

The default Main Hostel timetable is sample data. Update both normal-day and holiday timings to the confirmed hostel schedule, fill the weekly menu, upload the actual menu poster and post any current announcements.
