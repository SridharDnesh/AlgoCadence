# AlgoCadence — Duolingo-Style DSA Learning App

A clean, mobile-first, Duolingo-inspired DSA habit tracker for **NeetCode 150**, backed by **Supabase** (PostgreSQL + Auth + Row-Level Security) with offline/guest **IndexedDB** fallback.

Built for solving problems on **LeetCode** and logging your progress in 15 seconds from mobile or desktop—with spaced repetition, streaks, XP, and an opt-in **Friends & Family** streak board.

---

## Key Features

- **Learn Path (Duolingo-Style)**: All 18 NeetCode 150 topic units rendered as a clean vertical stepping-stone path with status colors, active "Start" indicator, and a top "Up Next" card.
- **15-Second Quick Log**: Tap any problem → open on LeetCode → log outcome (`Solved` / `Partial` / `Stuck`), help level, confidence (`1–5`), minutes spent, and an optional quick note.
- **Spaced Repetition (`Review` Tab)**: Automatically schedules reviews (`1 → 3 → 7 → 14 → 30` days), hides previous notes during active recall until revealed, and supports manual rescheduling.
- **Friends & Family Circle (`Friends` Tab)**: Opt-in leaderboard sharing display name, streak, solved count, mastered count, and XP with friends and family.
- **Cross-Device Cloud Sync (`Profile` Tab)**: Email/password accounts via **Supabase Auth** + PostgreSQL RLS, plus 1-click migration if you start in local guest mode.

---

## Local Setup

```bash
npm install
cp .env.example .env
# Add your VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to .env
npm run dev
```

### Database Schema

Apply [supabase/migrations/20261211_init.sql](supabase/migrations/20261211_init.sql) to your Supabase project. It creates:
- `public.profiles` (user preferences, streak/XP summary, opt-in `show_on_leaderboard`)
- `public.problem_attempts` (per-user attempt history with RLS)
- `public.revision_schedules` (unique `(user_id, problem_slug)` spaced repetition schedule with RLS)

---

## Deployment (Vercel / Netlify / Cloudflare Pages)

1. Push this repository to GitHub (`https://github.com/SridharDnesh/AlgoCadence.git`).
2. Import the repo in **Vercel** (framework preset: **Vite**, build command: `npm run build`, output directory: `dist`).
3. Add environment variables in Vercel Project Settings:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
4. In Supabase Dashboard → **Authentication → URL Configuration**, set your deployed Vercel URL as the **Site URL** and add it to **Redirect URLs** so sign-up confirmation links work seamlessly on mobile.

---

## Testing & Verification

```bash
npx tsc --noEmit
npm run lint
npm test
npm run build
```
