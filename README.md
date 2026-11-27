# MessMate — Hostel Mess App

A responsive hostel mess companion for students and mess admins, built with React, Vite and Supabase.

## Features

- Today's meal overview and current/next meal serving status.
- Monday–Sunday menu with breakfast, lunch, evening snacks and dinner.
- Original weekly menu poster uploads stored as the original file in Supabase Storage.
- Separate normal-day and holiday/Sunday schedules.
- Secure admin sign-in (email/password) and database-enforced admin permissions.
- Hostel-wise menus, timings and notices.
- Real-time updates across students' devices.
- Public read-only student experience; writes are restricted by Supabase Row Level Security.

## Run locally

```bash
npm install
npm run dev
```

Set these environment variables in `.env.local`:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Do not put a Supabase service-role or secret key in the frontend.

## Supabase setup

1. Create a Supabase project in the same region as most users (Asia South / Mumbai is the preferred region).
2. Run `supabase/migrations/202611280001_messmate_schema.sql` in the Supabase SQL Editor.
3. Copy the project URL and publishable key into `.env.local` and the Vercel Production, Preview and Development environments.
4. Follow [First mess admin setup](docs/ADMIN_SETUP.md) to create an Auth user and grant the `mess_admins` role.
5. Confirm the seeded Main Hostel schedule matches the real timetable, then upload the actual weekly menu poster.

## Deploy on Vercel

The GitHub repository is connected to the Vercel `hostel-mess` project. Vercel builds with `npm run build` and publishes `dist`. Configure the two Vite Supabase environment variables in the Vercel project before sharing the site.

## Data security

All exposed tables have Row Level Security enabled. Students can read active hostels, menus, timings and active notices. Only signed-in users listed in `public.mess_admins` can create or edit mess data. The Storage bucket is public-read for published menu posters; uploads and object management are limited to authorized admins.

Default Main Hostel times are sample values and must be confirmed before use.
