# Google Health OAuth — Multi-User Access

## Symptom

Non-admin users see **Error 403: access_denied** when connecting Google Health in Fitness Tracker. Admin accounts work because their Google email is on the OAuth **Test users** list.

This is **not** a LifeStacks data isolation bug. Each user's tokens and biometrics are stored per `user_id` with Supabase RLS:

- `fitness_provider_connections` — encrypted OAuth tokens, one row per user
- `fitness_biometrics` — synced sleep/steps/HR, scoped to `auth.uid()`

## Root cause

The Google Cloud OAuth client (`896803631583-…apps.googleusercontent.com`) is in **Testing** publishing status. Google only allows explicitly listed test users to grant Health API scopes.

Google Health scopes are **restricted** and require [app verification](https://developers.google.com/health/app-verification) before unrestricted public use.

## Immediate fix (per user)

1. Open [Google Cloud Console](https://console.cloud.google.com/) → project used for LifeStacks Health OAuth
2. **APIs & Services** → **OAuth consent screen**
3. Under **Test users**, click **+ Add users**
4. Add the user's **Google account email** (the one they select on Google's sign-in screen — may differ from their LifeStacks login)
5. **Save** — user retries **Connect Google Health**

Users can submit requests from Fitness Tracker → Biometrics → **Request Google Health access**. Admins see pending emails in **Admin Dashboard → Google Health OAuth Access**.

## Production fix (all users)

1. Complete OAuth consent screen (app name, logo, privacy policy URL, support email)
2. Enable **Google Health API** in the project
3. Confirm authorized redirect URI:
   - `https://lifestacks.ai/api/fitness/google-health/callback`
4. Submit for **Google Health app verification** (OAuth + CASA security assessment)
5. After approval, set publishing status to **In production**

Until verification completes, you can allow up to **100 test users** manually.

## Environment variables

```bash
GOOGLE_HEALTH_CLIENT_ID=...
GOOGLE_HEALTH_CLIENT_SECRET=...
# Optional override; defaults to NEXT_PUBLIC_SITE_URL + /api/fitness/google-health/callback
GOOGLE_HEALTH_REDIRECT_URI=https://lifestacks.ai/api/fitness/google-health/callback
```

Falls back to `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` if Health-specific vars are unset.

## Testing checklist

- [ ] Test user Google email added in Cloud Console
- [ ] Redirect URI matches production URL exactly
- [ ] User completes OAuth → redirected to `/modules/fitness-tracker?health=connected`
- [ ] Sync pulls data into `fitness_biometrics` with `source = google_health`
- [ ] Second user cannot read first user's biometrics (RLS)
