# Account setup: GitHub token, verification and password reset email, Google login

External credentials are optional for local development; production registration requires working mail delivery. Stop Evoltrixa (Ctrl+C), edit the file, save, and run `start.bat` again.
The `.env` files are created by `start.bat`. They hold secrets: never commit or share them.

## 1. GitHub token (fixes "GitHub rate limit reached")
1. GitHub > Settings > Developer settings > Personal access tokens > **Fine-grained tokens** > Generate new token.
2. Repository access: **Public Repositories (read-only)**. Add no other permissions. Pick an expiry date.
3. In `ai-service\.env` set `GITHUB_TOKEN=` to the token.

This raises the limit from 60 to 5000 requests per hour. The GitHub page in Evoltrixa shows how many are left.

## 2. Email verification and password reset (Gmail example)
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
Without SMTP, development verification and reset links are printed in the backend window (lines starting `[api]`). Never expose these links or logs. Register, open the verification link, and then log in. Verification links expire after 24 hours; reset links expire after 30 minutes. An unverified account can request a new verification email from the login page. Production signup/resend require mail configuration. Test actual email delivery before deployment.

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

## 4. Sharing development access safely

Commit only placeholder `.env.example` files. Each developer should use a personal GitHub token or a dedicated least-privilege development credential, and a separate test database where practical. For shared services, distribute secrets through a password manager or another approved encrypted channel, not Git, screenshots, chat logs or email. Generate local JWT and file-encryption keys with `npm run env:init`; preserve the file-encryption key for existing uploads and do not replace it casually. Configure the same random AI service key in both service environments. Never share production credentials with a development team. Rotate any secret exposed accidentally.
