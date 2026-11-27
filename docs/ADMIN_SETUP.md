# First mess admin setup

Student pages are public/read-only. Only users present in `public.mess_admins` can change menus, timings, hostels or notices.

1. In Supabase Dashboard, open **Authentication → Users** and create the first admin account with an email and password. Disable public sign-ups if they are not needed.
2. Copy that user's UUID from the Users table.
3. Open **SQL Editor** and run the following query after replacing the placeholder:

```sql
insert into public.mess_admins (user_id)
values ('PASTE-AUTH-USER-UUID-HERE')
on conflict (user_id) do nothing;
```

4. Open the live MessMate app, choose **Admin login**, and sign in with that email and password.

Do not put a Supabase service-role/secret key in the Vite frontend or in Vercel's `VITE_*` variables. The app only needs the project URL and publishable key in the browser; RLS policies authorize every write.

The default Main Hostel timetable is sample data. Update it to the hostel's confirmed timings and upload the actual weekly menu poster before sharing the app with students.
