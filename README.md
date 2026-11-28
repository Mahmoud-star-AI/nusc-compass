# NUSC Compass — Phase 1: Authentication

Login / sign-up / password-reset for the university digital platform
(National University of Sadat City). English UI. Accounts live in **Supabase**;
the 6-digit verification codes are delivered by real email via **EmailJS**.

## Run it
Open `index.html` in any browser, or serve the folder:

```
python3 -m http.server 8000
```

(Works from any origin, including file:// and any static host.)

## One-time Supabase setup
1. Open your Supabase project → **SQL Editor** → **New query**.
2. Paste the whole contents of `nusc-compass-supabase-setup.sql` → **Run**.
   The file is idempotent: it drops the old tables and recreates everything,
   so it replaces any earlier version you ran.
3. Done — the site connects with the project URL and publishable key already
   in `js/supabase.js`.

The SQL creates two locked-down tables (`students` keyed by the 14-digit
national ID, `verification_codes`) plus small SQL functions (security-definer
RPCs) that handle sign-in, sign-up, code checks and password reset. Row-level
security blocks all direct table access; the website can only call the
functions. Passwords are hashed server-side (SHA-256, salted with the
national ID). Supabase's own Auth/email is NOT used, so its 2-emails/hour
free-tier limit never applies — codes go out through EmailJS.

## What's working
- **Sign in** with National ID (14 digits) + password. A demo account is
  seeded: National ID `00000000000000` (placeholder), password `mahmoud1234#`,
  Gmail `mahmoudadel123xx@gmail.com`.
- **Create account**: full name, national ID (14 digits), Egyptian mobile
  (01 + 9 digits), Gmail, password with live strength meter + confirm field.
  The account is NOT activated until the 6-digit code sent to the Gmail is
  entered correctly (codes expire in 10 minutes, resend available).
- **Forgot password**: enter the Gmail on the account → real 6-digit code by
  email → new password.
- Full validation with inline errors.
- Deep links for previews: `index.html#login`, `#signup`, `#forgot`.

## Email delivery (EmailJS)
`js/email.js` holds three public values (safe to ship in the front-end):
`EMAILJS_PUBLIC_KEY`, `EMAILJS_SERVICE_ID`, `EMAILJS_TEMPLATE_ID`.
The Gmail that sends the codes is connected in the EmailJS dashboard
(Service `service_pk2ec7r`). Template variables: `to_email`, `to_name`, `code`.
Free tier: 200 emails/month. If the sender Gmail or keys ever change, update
the three constants only.

## Swap in the real campus photo
Replace `assets/campus.jpg` with the final photo. The current one is the
520px original upscaled to 1920px — acceptable under the dark overlay, but a
higher-resolution original will look sharper on large screens.

## Sign-in lockout (v7)
Run `nusc-compass-v7-login-lock.sql` once in the SQL Editor (keeps all
accounts; replaces v6). Three wrong passwords in a row lock that
national ID for a full hour. The UI counts down the attempts, then shows a
locked screen with a live mm:ss countdown until the form re-enables. A correct sign-in or a password reset clears the count.

## Notes for later phases
- `students.student_id` and `students.faculty` columns exist but are empty —
  fill them from the profile page later; they are never asked at sign-up.
- The demo account is for the hackathon jury; delete the seed line before
  real students use it.
- Never store national ID numbers anywhere outside the Supabase table.
