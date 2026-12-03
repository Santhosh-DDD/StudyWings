# StudyWings

Academic learning and resource-management platform for engineering students. StudyWings brings notes, previous-year question papers (PYQs), syllabus and AI-generated practice questions together, organised by department, regulation, semester, subject and unit.

## Features

- **Students:** browse the academic catalog, read PDFs in the browser, download where allowed, bookmarks, recently viewed, AI practice questions from real unit topics, and content reports with status tracking.
- **Contributors** (approved by an admin): upload PDFs, track submissions, fix and resubmit rejected items.
- **Admins:** manage the academic hierarchy, approve or reject submissions, manage resources and storage health, review reports, manage users and contributor requests, view AI usage and edit platform settings. Admin actions are written to an audit log.
- Search across subject codes, names and topics; responsive from 375 px phones to large desktops.

## Stack

React 19 + TypeScript + Vite · Tailwind CSS · React Router · lucide-react · react-pdf · zod · Supabase (Postgres, Auth, Storage, RLS, Edge Functions) · Anthropic Messages API (Edge Function only) · Vercel hosting.

## Project layout

```
src/            React app (pages, components, services, context, hooks)
supabase/
  migrations/   Schema, RLS, storage and trusted SQL functions (0001–0011)
  functions/    Edge Functions: resource-access, generate-questions
scripts/        Build helpers (copies the pdf.js worker into public/)
```

## Local setup

Requirements: Node.js 22 LTS or newer and npm. Docker is only needed if you run Supabase locally.

```bash
npm install
cp .env.example .env.local   # then fill in the two values
npm run dev                   # http://localhost:5173
```

`.env.local` needs only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (Supabase dashboard → Project Settings → API). Both are public and protected by RLS. **Never** put the service-role key or the Anthropic key in a `VITE_` variable or in frontend code.

Useful scripts: `npm run build` (type check + production build), `npm run lint`, `npx tsc --noEmit -p tsconfig.app.json`.

## Supabase setup

1. Create a Supabase project.
2. Link the CLI to it:
   ```bash
   npx supabase login
   npx supabase link --project-ref <project-ref>
   ```
3. Apply all migrations to the linked project (check with `--dry-run` first):
   ```bash
   npx supabase db push --remote --dry-run
   npx supabase db push --remote
   ```
4. Regenerate TypeScript types after any schema change:
   ```bash
   npx supabase gen types typescript --remote > src/types/database.ts
   ```

Migrations create every table with RLS enabled, the trusted admin functions, the AI quota functions and the Storage bucket and policies. No academic content is seeded; admins enter it through the app.

### Storage

Migration `0003_storage.sql` creates the private `resources` bucket (PDF only, 20 MB). Contributors upload only to `pending/<their user id>/`. Students never read the bucket directly: the `resource-access` Edge Function checks the resource and `allow_download` and returns a short-lived signed URL. Do not make the bucket public.

### Edge Functions and secrets

```bash
npx supabase secrets set ANTHROPIC_API_KEY=<your Anthropic key>
npx supabase secrets set ANTHROPIC_MODEL=<model id, e.g. claude-sonnet-5-5>
npx supabase functions deploy resource-access
npx supabase functions deploy generate-questions
```

`SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are provided to functions automatically. Keep JWT verification on (the default). Both functions also verify the user themselves. The AI daily limit comes from the `ai_daily_limit` platform setting (default 10) and can be changed in **Admin → Settings**.

### Auth settings (Supabase dashboard → Authentication)

- **Site URL:** your production URL, e.g. `https://studywings.example.com`.
- **Redirect URLs:** `https://<your-domain>/login` and `https://<your-domain>/reset-password` (add the `http://localhost:5173/...` equivalents for development).
- Turn on email confirmations and require passwords of at least 8 characters for production.
- Configure custom SMTP before launch; the built-in mailer is rate-limited.

## Creating the first admin

Roles cannot be changed from the app by the user themselves, and new accounts are always `student`. Promote the first admin once, from the Supabase **SQL Editor** (which runs as the database owner):

1. Register normally in the app and confirm the email.
2. Run, replacing the email:
   ```sql
   update public.profiles
      set role = 'admin'
    where id = (select id from auth.users where email = 'admin@example.com');
   ```
3. Sign out and sign in again. Further admins and contributors are managed from **Admin → Users**, which is audited and keeps at least one active admin.

## Deploying to Vercel

1. Push the repository to GitHub.
2. In Vercel, **Add New → Project** and import the repository. `vercel.json` sets the Vite framework, `npm run build`, the `dist` output, the SPA rewrite and security headers.
3. Add environment variables for Production (and Preview if used): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
4. Deploy, then add the production domain to the Supabase Site URL and Redirect URLs (see above).
5. Optional: add a custom domain in Vercel → Settings → Domains. Vercel issues HTTPS certificates automatically.

Database migrations and Edge Functions are **not** deployed by Vercel. Apply them with the Supabase CLI before deploying a frontend that depends on them.

See [DEPLOYMENT.md](DEPLOYMENT.md) for the full release checklist and [TESTING.md](TESTING.md) for manual test cases.

## Security model

- Authorization is enforced by Postgres RLS, column grants and `SECURITY DEFINER` functions that check `is_admin()` and set an empty `search_path`. Frontend role checks are only for the UI.
- Users cannot change their own role or approve their own contributor request.
- Students see only published, non-deleted resources; submissions stay private to their contributor and admins.
- Approval publishes exactly the version the admin reviewed; a submission edited during review is refused.
- AI quota is reserved atomically in the database by the Edge Function (service role only).
- Admin catalog, resource, report, settings, role and approval changes are written to `admin_audit_logs`.

Known limitations: view-only PDFs can still be saved by a determined user (any PDF shown in a browser can be); deactivated accounts keep their session until it expires, but lose PDFs, AI, uploads and admin access.
