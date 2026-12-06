# Account setup: GitHub token, password reset email, Google login

All three are optional. Stop Evoltrixa (Ctrl+C), edit the file, save, and run `start.bat` again.
The `.env` files are created by `start.bat`. They hold secrets: never commit or share them.

## 1. GitHub token (fixes "GitHub rate limit reached")
1. GitHub > Settings > Developer settings > Personal access tokens > **Fine-grained tokens** > Generate new token.
2. Repository access: **Public Repositories (read-only)**. Add no other permissions. Pick an expiry date.
3. In `ai-service\.env` set `GITHUB_TOKEN=` to the token.

This raises the limit from 60 to 5000 requests per hour. The GitHub page in Evoltrixa shows how many are left.

## 2. Password reset email (Gmail example)
1. In your Google Account, turn on 2-Step Verification.
2. Create an **App password** (search "App passwords" in the account settings). Do not use your normal password.
3. In `backend\.env`:
```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=youraddress@gmail.com
SMTP_PASS=the16characterapppassword
MAIL_FROM=youraddress@gmail.com
```
Without these, the reset link is printed in the `start.bat` window (lines starting `[api]`). This works for local development only.

## 3. Google login
1. Open https://console.cloud.google.com and create a project.
2. Configure the OAuth consent screen (Google Auth Platform): External, app name, your email. While in testing, add your Gmail under **Test users**.
3. Create credentials > **OAuth client ID** > Web application.
4. Authorised JavaScript origin: `http://localhost:5173`
5. Authorised redirect URI: `http://localhost:5173/api/auth/google/callback` (must match exactly)
6. In `backend\.env`:
```
GOOGLE_CLIENT_ID=...apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=...
```
The **Continue with Google** button appears only when both are set.

If you already have a password account with the same email, log in with the password first, then use **Account settings > Connect Google**.

Menu names on GitHub and Google can change over time.
