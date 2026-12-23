# DriveQueue — Driving Lesson Queue Management System

A responsive Next.js App Router + PostgreSQL + Prisma queue management system built for driving lesson batches (50 students across two 25-student shifts) with anti-cheat QR code check-in, synchronized negative-overtime countdown timers, approaching-turn alerts, Excel batch import, passwordless Google OAuth, and permanent daily logs.

## Key Features

- **Admin-Controlled Daily Queue**: Instructor creates a daily queue with date, shift (`Shift 1` / `Shift 2` / `Combined`), start & estimated end time, and configurable minutes per student (e.g. 5 or 10 min).
- **Anti-Cheat QR & Manual Roll-No Check-In**:
  - Generates a unique session QR code (`/checkin?token=...`).
  - Students scan with their phone camera (or enter Roll No) to auto-fill Name, Phone, Avatar, and Shift and join in strict **First-Come-First-Served (FCFS)** order.
  - Enforces **duplicate prevention** (`@@unique([queueId, studentId])`) and **single-device lock** so one phone cannot check in multiple friends.
- **Live Synchronized Timer with Negative Countdown**:
  - Server-synced timer counts down (`08:00` → `00:00`) and automatically continues into **negative overtime** (`-00:01`, `-01:45`) so extra minutes taken are visible to everyone.
  - Admin controls: **Start Turn**, **Stop & Mark Done**, **Finish & Start Next**, and **Missing · Move to Bottom** (or start deferred/returning students immediately with **Start Now**).
- **Approaching Turn Alerts (Next 1 / 2 / 3)**:
  - Admin can notify the next 1, 2, or 3 waiting students with one click.
  - Students see live in-app alert banners, hear a Web Audio chime, and receive browser Web Notifications.
- **50-Student Roster & Excel Import**:
  - Pre-provisioned in SQL migrations ([Shift 1](prisma/migrations/20261223184531_real_brtc_roster_and_phone_auth/migration.sql) & [Shift 2](prisma/migrations/20261223190000_real_brtc_shift2_roster/migration.sql)) with 1 Admin (`ADMIN-01`) + 50 BRTC-SICIP Students (25 Morning Shift 1, 25 Afternoon Shift 2; 39 Male, 11 Female) including Roll No, Name, Father Name, and Mobile Number.
  - Admin can import/update students from `.xlsx`, `.xls`, or `.csv` files (includes downloadable `.xlsx` template and dry-run preview).
- **Phone Number + Default Password & Passwordless Google OAuth**:
  - Every student and admin account can sign in with their **Mobile Number** (or Roll No) and the default password (`123456`, configurable via `DEFAULT_USER_PASSWORD` and changeable via `/api/auth/change-password`).
  - Only `ADMIN` can perform CRUD and timer/queue controls. Students and viewers have read-only access to the live queue, countdown timer, and daily logs.
  - Attach any user's Gmail in the migration SQL or Students UI to also let them sign in with **Continue with Google** without a password.
- **Permanent Daily Logs (`/logs`)**:
  - Searchable, filterable history visible to all users: Serial #, Start Time, End Time, Total Taken Time, Overtime (`+/-`), and Status.

---

## Local Development Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Start PostgreSQL** (using Docker or your local Postgres):
   ```bash
   docker run -d --name qms-postgres -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=qms -p 5432:5432 postgres:16-alpine
   ```

3. **Configure environment**:
   Copy `.env.example` to `.env` and adjust if needed.

4. **Apply Prisma migrations (creates tables + 1 Admin + 50 Students)**:
   ```bash
   npx prisma migrate deploy
   ```

5. **(Optional) Seed sample yesterday logs & today's active queue**:
   ```bash
   npm run db:seed
   ```

6. **Run the app**:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.
   - Admin login: `01700000000` (or `ADMIN-01`) / `123456`
   - Student login: Student Mobile Number (e.g. `01581903192` or `01302478437`) / `123456`

---

## Free Vercel Deployment (with Neon or Supabase PostgreSQL)

1. **Create a Free PostgreSQL Database**:
   - Create a free database on [Neon](https://neon.tech) or [Supabase](https://supabase.com) and copy your PostgreSQL connection string (`DATABASE_URL`).

2. **Configure Google OAuth (Optional Passwordless Login)**:
   - In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), create an OAuth 2.0 Client ID (Web application).
   - Add Authorized Redirect URI:
     `https://<your-vercel-app>.vercel.app/api/auth/google/callback`
   - Copy `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
   - Update user emails in `prisma/migrations/20261223174500_manual_user_roster/migration.sql` (or in the Admin Students page) to match each student's and the admin's Gmail.

3. **Deploy to Vercel**:
   - Push this repository to GitHub and import it on [Vercel](https://vercel.com).
   - Add Environment Variables in Vercel Project Settings:
     - `DATABASE_URL` = your Neon/Supabase Postgres URL
     - `AUTH_SECRET` = strong random 32+ char string
     - `NEXT_PUBLIC_APP_URL` = `https://<your-vercel-app>.vercel.app`
     - `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET`
     - `NEXT_PUBLIC_ENABLE_DEMO_LOGIN` = `false` (recommended for production once Google OAuth is enabled)
   - `vercel.json` automatically runs `npm run vercel-build` (`prisma generate && prisma migrate deploy && next build`).
