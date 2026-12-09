# Deploying AuraFit

This guide puts AuraFit on the internet with:

| Part           | Service                                    | What runs there                                     |
| -------------- | ------------------------------------------ | --------------------------------------------------- |
| Web (Next.js)  | Vercel                                     | The pages people open; forwards `/api/*` to the API |
| API (Express)  | Railway **or** Render                      | The Docker image in `apps/api/Dockerfile`           |
| Database       | Neon (or Railway / Render PostgreSQL)      | PostgreSQL 15 or newer                              |
| Email          | Resend                                     | Verification and password-reset emails              |

Prices, free tiers and dashboard layouts change often. Check each service's current pricing
page and docs; the steps below describe what to set, which stays the same.

> **Try it locally first.** `docker compose -f docker-compose.prod.yml up --build` runs the
> same production images on your machine (see the README, "Production build"). If it works
> there, the hosted version usually only differs in environment variables.

## How the pieces fit

```text
browser ──> https://your-domain.com  (Vercel, Next.js)
                │  pages
                └─ /api/*  ──rewrite──>  https://<api-host>/api/*  (Railway/Render, Express)
                                                    └──> PostgreSQL (Neon)   └──> Resend
```

The browser only ever talks to your web domain. Next.js forwards every `/api/*` request to the
API, so the session cookie belongs to your web domain and there are no cross-site cookie or
CORS problems. The API's own address can stay the host's default URL; nobody needs to see it.

## Order of work

1. Database (you need its URL for the API).
2. Email domain (DNS can take a while to verify, so start early).
3. API (needs the database URL; runs migrations on deploy).
4. Web (needs the API URL).
5. Custom domain, then update `FRONTEND_URL` on the API.
6. First admin account, then the production checklist.

## 1. Database on Neon

1. Create a Neon project in the region closest to where the API will run.
2. Create a database (for example `aurafit`) and copy its connection string.
   Use the **direct** connection (not the "pooled" one): the API keeps its own connection
   pool, and `prisma migrate deploy` needs a direct connection.
3. Make sure it ends with `?sslmode=require`. This is your `DATABASE_URL`.
4. Check the plan's backup / point-in-time restore window and note it in your privacy policy.

Using Railway or Render PostgreSQL instead works the same way: create the database in the
same project as the API and use its internal connection URL as `DATABASE_URL`.

## 2. Email with Resend

1. Create a Resend account and add your domain (a subdomain such as `mail.your-domain.com`
   keeps email reputation separate from your main domain).
2. Resend shows DNS records (SPF and DKIM, and usually an MX record for bounces). Add them
   at your domain registrar exactly as shown, then press **Verify** in Resend. DNS changes
   can take from minutes to a few hours.
3. Create an API key with **sending access** only. This is `RESEND_API_KEY`.
4. Choose the sender, using the verified domain:
   `EMAIL_FROM=AuraFit <no-reply@mail.your-domain.com>`.

Without a verified domain, verification emails either fail or land in spam, and nobody can
finish signing up.

## 3. API on Railway

1. New project → **Deploy from GitHub repo** → choose this repository.
2. In the service settings:
   - **Root directory:** leave empty (the repository root). The Dockerfile needs the whole
     monorepo because it builds `packages/shared` too.
   - **Dockerfile path:** add the variable `RAILWAY_DOCKERFILE_PATH=apps/api/Dockerfile`.
   - **Pre-deploy command:** `npm run db:release`
     (runs `prisma migrate deploy`, then adds any missing shared-library exercises. It never
     runs `migrate dev`, never deletes data, and never creates demo users in production.)
   - **Healthcheck path:** `/api/v1/health`
3. Add the environment variables from the table below.
4. Deploy. In the deploy logs you should see the migrations applied, then
   `AuraFit API listening on ...`.
5. Under **Networking**, generate a public domain. This is the `API_URL` for Vercel
   (for example `https://aurafit-api-production.up.railway.app`).

## 3 (alternative). API on Render

1. New → **Web Service** → connect this repository → runtime **Docker**.
2. **Dockerfile path:** `./apps/api/Dockerfile`, **Docker build context:** `.` (repository root).
3. **Pre-deploy command:** `npm run db:release`. If your plan has no pre-deploy command,
   run it once per deploy from the service's **Shell** before traffic switches, or use a
   [one-off job](https://render.com/docs/jobs) with the same image.
4. **Health check path:** `/api/v1/health`.
5. Add the environment variables below. The service URL (`https://<name>.onrender.com`) is
   the `API_URL` for Vercel.

### API environment variables

| Variable             | Example                                                  | Notes                                                                                                   |
| -------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`           | `production`                                             | Already set by the Docker image.                                                                        |
| `DATABASE_URL`       | `postgresql://user:pass@host/aurafit?sslmode=require`    | From step 1.                                                                                            |
| `BETTER_AUTH_SECRET` | output of `openssl rand -base64 32`                      | 32+ characters. Changing it signs everyone out.                                                         |
| `FRONTEND_URL`       | `https://your-domain.com`                                | The web address people use. The only origin CORS allows; used for links in emails and for cookies.      |
| `RESEND_API_KEY`     | `re_...`                                                 | Required in production. From step 2.                                                                    |
| `EMAIL_FROM`         | `AuraFit <no-reply@mail.your-domain.com>`                | Must use the domain verified in Resend.                                                                 |
| `TRUST_PROXY`        | `2`                                                      | How many proxies sit in front of the API. See "Client IP addresses" below.                              |
| `PORT`               | (leave unset)                                            | Railway and Render set it. Defaults to 4000.                                                            |
| `LOG_LEVEL`          | `info`                                                   | Optional.                                                                                               |

Never set `EMAIL_TRANSPORT=console` on a real server: it prints sign-in links to the logs.
Never set `DEMO_USER_PASSWORD` or `DEMO_ADMIN_PASSWORD` in production (they are ignored there).

### Client IP addresses (`TRUST_PROXY`)

Rate limits and the security log use the visitor's IP address, which the API reads from the
`X-Forwarded-For` header. `TRUST_PROXY` says how many proxies in front of the API may add to
that header. With Vercel forwarding to Railway or Render there are usually **two** (Vercel,
then the API host's load balancer), so start with `2`.

Check it: after deploying, log in, open **Admin → Users → your account** and look at the IP in
the security log. It should be your own public IP (search "what is my IP"). If it is a
datacenter address, increase the number by one; if it is wrong in another way, lower it.
Too high a number lets visitors fake their IP, so do not just set `true`.

## 4. Web on Vercel

1. New project → import this repository.
2. **Root directory:** `apps/web`. Vercel detects Next.js and installs the npm workspaces
   from the repository root.
3. **Build command:** `cd ../.. && npm run build -w @aurafit/shared && npm run build -w @aurafit/web`
   (the shared package must be built before the web app).
4. Environment variables (set them for **Production**, and for **Preview** if you use previews):

| Variable               | Example                          | Notes                                                                                     |
| ---------------------- | -------------------------------- | ----------------------------------------------------------------------------------------- |
| `API_URL`              | `https://aurafit-api.up.railway.app` | The API from step 3, no trailing slash. Used at **build** time for the `/api` rewrite, so redeploy after changing it. |
| `NEXT_PUBLIC_SITE_URL` | `https://your-domain.com`        | Used in page metadata, the sitemap and social previews. Also fixed at build time.         |

5. Deploy, then open the Vercel URL. The landing page should load and
   `https://<vercel-url>/api/v1/health` should return `{"success":true,...}`.

Preview deployments get their own URLs, but the API only accepts `FRONTEND_URL`, so signing
in works on the production domain only. That is intended.

## 5. Custom domain (one domain for web and API)

1. In Vercel → **Domains**, add `your-domain.com` (and `www.your-domain.com` redirecting to it)
   and create the DNS records Vercel shows at your registrar.
2. Once it is live, set on the API: `FRONTEND_URL=https://your-domain.com`, and redeploy the
   API. Set `NEXT_PUBLIC_SITE_URL=https://your-domain.com` on Vercel and redeploy the web.
3. You do not need an `api.` subdomain: the browser reaches the API at
   `https://your-domain.com/api/...` through the rewrite. Session cookies are set for
   `your-domain.com`, marked `Secure` and `HttpOnly`.

## 6. First admin account

1. Sign up on the live site with your own email and verify it.
2. Run the role script against the production database, from the API service's shell
   (Railway: **service → ⋯ → Shell**; Render: **Shell** tab):

   ```bash
   node dist/src/scripts/set-role.js you@example.com ADMIN
   ```

   Or from your computer with the production `DATABASE_URL` in `apps/api/.env`:
   `npm run user:role -- you@example.com ADMIN`.
3. Sign out and in again; the **Admin** item appears in the menu.

## Updating

Push to the main branch. Vercel and Railway/Render rebuild automatically. The API's
pre-deploy command applies new migrations before the new version takes traffic.
Create migrations only in development (`npm run db:migrate`) and commit them; production only
ever runs `migrate deploy`.

## Production checklist

Do not invite anyone until every box is ticked.

**Secrets and configuration**

- [ ] `BETTER_AUTH_SECRET` is a fresh random value used nowhere else (not the one from your `.env`).
- [ ] The database password is strong and the URL uses `sslmode=require`.
- [ ] No `.env` file is committed (`git ls-files | grep -i env` shows only `*.example` files).
- [ ] `EMAIL_TRANSPORT` is unset (or `resend`), and no demo passwords are set.
- [ ] `FRONTEND_URL` and `NEXT_PUBLIC_SITE_URL` are the final `https://` domain.
- [ ] `TRUST_PROXY` checked: the security log shows your real IP.

**Email**

- [ ] The Resend domain is verified.
- [ ] Sign up with a real address: the verification email arrives (check it is not in spam)
      and the link works.
- [ ] "Forgot password" sends an email and the reset link works.

**Data**

- [ ] Automatic daily backups are on at the database host.
- [ ] You restored one backup into a new database once, and the app worked against it.
- [ ] No demo users exist in production (`demo@aurafit.local`, `admin@aurafit.local`).
- [ ] Your own admin account exists (step 6).

**Monitoring**

- [ ] Error monitoring is added to web and API (for example Sentry, which has a free tier).
      AuraFit does not include it yet: add the SDK and its DSN as an environment variable.
- [ ] You know where to read logs (Vercel → Logs, Railway/Render → Logs).
- [ ] An uptime check pings `https://your-domain.com/api/v1/health` (it returns 503 when the
      database is unreachable).

**Legal**

- [ ] The privacy policy (`apps/web/app/(marketing)/privacy/page.tsx`) has no `TODO` left:
      what is collected, why, where it is hosted, the backup window, how to delete it, a
      contact address, and that admins can see account and training data to run the service.
- [ ] The terms (`apps/web/app/(marketing)/terms/page.tsx`) have no `TODO` left, including a
      minimum age and the health disclaimer.
- [ ] Someone qualified has read both if this is a serious launch.

## Troubleshooting

| Symptom                                              | Usual cause                                                                                           |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| API exits at start with "Invalid environment variables" | The log lists every missing or invalid variable. Set them and redeploy.                            |
| `/api/...` on the web domain returns 404 or 500       | `API_URL` on Vercel is wrong, or was changed without a redeploy (it is fixed at build time).         |
| Sign-up works but no email arrives                    | `RESEND_API_KEY` or `EMAIL_FROM` wrong, or the domain is not verified. The API log shows the Resend status. |
| Login succeeds but you are immediately logged out     | `FRONTEND_URL` does not exactly match the address in the browser (`https`, `www`, trailing path).   |
| "Too many requests" for everyone at once              | `TRUST_PROXY` too low: every visitor looks like the same proxy IP.                                    |
| Pre-deploy fails with a migration error               | Read the Prisma error. Never fix production with `migrate dev` or `db push`; fix the migration locally and redeploy. |
