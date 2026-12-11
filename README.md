# AlgoCadence — Minimal DSA Learning Dashboard

A clean, distraction-free, mobile-friendly DSA learning app for **NeetCode 150**, backed by **Supabase** (PostgreSQL + Google OAuth / Email Auth + Row-Level Security) with offline/guest **IndexedDB** fallback.

Designed with a sleek Linear/Vercel dark-first interface and subtle animations: solve problems on **LeetCode**, log attempts in under 30 seconds from desktop or mobile, stay consistent with spaced repetition, and share streaks with friends and family.

---

## Features

- **Overview**: Up Next CTA, Today's Focus queue, Roadmap Progress, Independent vs. Assisted solves, Streak & XP cards, Difficulty Breakdown, and Topic Progress across all 18 NeetCode 150 categories.
- **Roadmap**: NeetCode 150 organized by topic or searchable list with difficulty/status filters and one-click LeetCode/NeetCode links.
- **Review (Spaced Repetition)**: Active-recall review queue (`1 → 3 → 7 → 14 → 30` days), hidden previous notes until revealed, and manual rescheduling.
- **Friends & Family**: Opt-in leaderboard sharing display name, streak, solved count, mastered count, and XP.
- **Account & Cloud Sync**: One-click **Continue with Google** OAuth or email/password via Supabase Auth, plus local guest-to-cloud sync.

---

## Local Setup

```bash
npm install
cp .env.example .env
# Add your VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to .env
npm run dev
```

### Google OAuth Setup in Supabase

1. Create a Web OAuth Client ID in Google Cloud Console (**Auth Platform → Clients**).
2. Add your Supabase callback URL under **Authorized redirect URIs**:
   `https://svdkfyndhzstfqzfjlvm.supabase.co/auth/v1/callback`
3. Add your local (`http://localhost:5173`) and deployed Vercel URLs under **Authorized JavaScript origins**.
4. Paste the Google **Client ID** and **Client Secret** into Supabase Dashboard → **Authentication → Providers → Google**.
5. In Supabase → **Authentication → URL Configuration**, set your deployed URL as **Site URL** and add it to **Redirect URLs**.

---

## Testing & Build

```bash
npx tsc --noEmit
npm run lint
npm test
npm run build
```
