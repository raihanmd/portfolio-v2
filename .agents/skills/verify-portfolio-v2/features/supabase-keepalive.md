# Supabase keepalive and media check

## Purpose

GitHub Actions runs two independent jobs every six hours and on manual dispatch:

- **media-check** fetches a published TIL page and proves every Supabase Storage image it references is actually served.
- **query-database** calls the authenticated keepalive endpoint, which runs `SELECT 1` against the Supabase Postgres connection.

The media check is a monitor. Storage reads can be answered by Supabase's CDN without touching Postgres, so a passing media check is not proof that the project counts as active.

## Source

- `.github/workflows/supabase-keepalive.yml`
- `src/app/(payload)/api/cron/supabase-keepalive/route.ts`
- `.env.example` (`SUPABASE_KEEPALIVE_DATABASE_URL`, `CRON_SECRET`)

## Preconditions

- The workflow file exists on the **default branch** (`main`). GitHub ignores `schedule` triggers on other branches, which is why the earlier keepalive never ran while it lived on a feature branch.
- The endpoint is deployed at `https://raihanmd.xyz/api/cron/supabase-keepalive`.
- The caller has `CRON_SECRET`; the server has matching `CRON_SECRET` and `SUPABASE_KEEPALIVE_DATABASE_URL` values.
- Keep both secrets out of command output and evidence.

## Verify

Media check: fetch `https://www.raihanmd.xyz/til/2026-10-13`, collect `https://<ref>.supabase.co/storage/v1/object/public/...` URLs from the HTML, then request each one. Expect HTTP 200, an `image/*` content type, and a non-trivial body. A missing object returns HTTP 400 with `application/json`, so the check fails on both status and content type.

Database query: send `GET` with `Authorization: Bearer $CRON_SECRET` to the endpoint. Expect HTTP 200 and `{"ok":true}`. A 503 means one or both server settings are missing; 401 means the bearer secret does not match; 502 means the database connection or query failed. A 502 body carries `code` (Node errno or Postgres SQLSTATE, or `UNKNOWN`) and a URL-redacted `reason`, which distinguishes a DNS/network failure (`ENOTFOUND`, `ENETUNREACH`, `ECONNREFUSED`) from a credential or TLS failure (`28P01`, `28000`, certificate errors). The workflow prints that body in the run log. The workflow skips this step with a warning when `CRON_SECRET` is absent.
The `pg` client always has an `error` listener attached: node-postgres emits asynchronous `error` events when the server drops a connection after socket setup, and an unhandled `error` event kills the whole Next.js server (which the tunnel surfaces as a plain-text `error code: 502` without our JSON body). A 502 must therefore come from our route with a JSON body; a plain-text 502 means the process or proxy failed outside the route.

Run `gh workflow run supabase-keepalive.yml`, then `gh run list --workflow=supabase-keepalive.yml`. Record run URL, result, origin, status, timestamp, and commit; never record the secret or database URL.

## Limits

Both jobs prove the system worked at the moment they ran. Neither proves future scheduled runs, and neither guarantees Supabase treats the project as active.

The media check exists to detect a paused or broken Supabase project quickly. It cannot prevent pausing. Only database activity (or a paid plan) does that, and Supabase does not guarantee that a few requests per day are enough.

A red media check also cannot distinguish a paused project from a deleted object or a changed public bucket URL. Read the failing URL and status before concluding the project was paused.
