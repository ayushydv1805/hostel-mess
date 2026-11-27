# MessMate — Hostel Mess App

A responsive hostel mess companion for students and mess admins.

## Phase 1 features

- Today's meal overview and serving status.
- Day-wise weekly menu with breakfast, lunch, evening snacks and dinner.
- Upload and display the original weekly menu poster without resizing or recompressing the file.
- Separate normal-day and holiday/Sunday schedules.
- Editable serving hours.
- Hostel selector and the ability to add separate hostel locations.
- Notices and announcements.
- Responsive layouts for desktop and mobile.
- Local persistence using IndexedDB, including the uploaded image.

## Run locally

```bash
npm install
npm run dev
```

Create a production build:

```bash
npm run build
npm run preview
```

## Important Phase 1 limitation

This version stores data in the current browser using IndexedDB. It is useful for UI review and local testing, but changes do **not** synchronize between different students' devices. The Admin tools are a local prototype and are not protected by authentication.

Before using this for a real hostel, connect a shared backend (for example Supabase) for:
- secure admin login and role-based access;
- shared menu, timing, hostel and notice data;
- cloud image storage with original file bytes;
- real-time updates for students across devices.

Default timings are sample values. An admin should replace them with the hostel's actual schedule before publishing.
