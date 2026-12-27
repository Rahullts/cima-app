# CIMA

Independent movie & TV discovery platform, personal viewing diary, and universal Android PWA Share-to-Watchlist app.

- **Repository:** `https://github.com/Rahullts/cima-app`
- **Production URL:** `https://cima-app.onrender.com` *(configure independent Render service `cima-app`)*
- **Database & Auth:** Independent Supabase project (do not share credentials with Cineaste).

## Local Development

```bash
npm install
cp .env.example .env.local # Fill with CIMA's own Supabase & TMDB keys
npm run dev
```

## Production Deployment (Render)

1. Connect `https://github.com/Rahullts/cima-app` to a **new** Render Web Service named `cima-app` (Blueprint `render.yaml`).
2. Configure environment variables in Render Dashboard:
   - `NODE_VERSION=20.18.0`
   - `NODE_ENV=production`
   - `NEXT_PUBLIC_APP_URL=https://cima-app.onrender.com` (match actual Render URL)
   - `NEXT_PUBLIC_SUPABASE_URL` (CIMA's independent Supabase project)
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` (CIMA's independent anon/publishable key)
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (same new publishable key)
   - `TMDB_API_KEY` (or `TMDB_READ_ACCESS_TOKEN`) for live TV series & full director credits
3. Apply `supabase/migrations/*.sql` to the **new** CIMA Supabase project only.
4. Add `https://<your-cima-url>.onrender.com/auth/callback` to Supabase Auth → URL Configuration → Redirect URLs.
