# MessMate — Hostel Mess App

A responsive hostel mess companion for students and mess admins, built with React, Vite and Supabase.

## Live app

https://hostel-mess-ayush0018.vercel.app

## Features

- Today's meal overview and current/next meal serving status.
- Monday–Sunday menu with breakfast, lunch, evening snacks and dinner.
- Original weekly menu poster uploads stored in Supabase Storage.
- Separate normal-day and holiday/Sunday schedules.
- Secure admin sign-in and database-enforced admin permissions.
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
VITE_SUPABASE_URL=https://xsunvqtezftzprsatckp.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Do not put a Supabase service-role or secret key in the frontend.

## Supabase project

- Project: `hostel-mess`
- Region: `ap-south-1` (Mumbai)
- Migrations are in `supabase/migrations/`.
- Follow [First mess admin setup](docs/ADMIN_SETUP.md) to create the first Auth user and grant the `mess_admins` role.

## Deployment

The GitHub repository is connected to Vercel project `hostel-mess`. Pushes to `main` trigger production deployments. Vercel builds with `npm run build` and publishes `dist`.

Render is not needed for this architecture: the frontend is static on Vercel and Supabase provides the database, authentication, storage and realtime services.

## Android and Windows apps

MessMate is also packaged as:
- **Android APK:** built with Capacitor and opens the production MessMate app.
- **Windows installer:** built with Electron and opens the same production app in a desktop window.

Both editions use the same online Supabase data as the website, so an internet connection is required for live menus, notices and admin updates.

After the packaging workflow succeeds, download the latest builds here:
- Android: https://github.com/ayushydv1805/hostel-mess/releases/latest/download/MessMate-Android.apk
- Windows: https://github.com/ayushydv1805/hostel-mess/releases/latest/download/MessMate-Windows-Setup.exe

Build workflow: `.github/workflows/package-apps.yml`. The Android build is a debug-signed APK for direct installation; Windows is an unsigned installer, so Windows SmartScreen may show its standard publisher warning.

## Data security

All application tables have Row Level Security enabled. Students can read active hostels, menus, timings and active notices. Only signed-in users listed in `public.mess_admins` can create or edit mess data. Menu poster retrieval is public so students do not need an account to view the weekly image.

Default Main Hostel times are sample values and must be confirmed before use.
