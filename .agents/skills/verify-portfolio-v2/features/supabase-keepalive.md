# Supabase keepalive service

## Purpose

GitHub Actions calls the authenticated keepalive endpoint every eight hours and on manual dispatch. The endpoint checks the configured Supabase Postgres connection with `SELECT 1`.

## Source

- `.github/workflows/supabase-keepalive.yml`
- `src/app/(payload)/api/cron/supabase-keepalive/route.ts`
- `.env.example` (`SUPABASE_KEEPALIVE_DATABASE_URL`, `CRON_SECRET`)

## Preconditions

- The endpoint is deployed at `https://raihanmd.xyz/api/cron/supabase-keepalive`.
- The caller has `CRON_SECRET`; the server has matching `CRON_SECRET` and `SUPABASE_KEEPALIVE_DATABASE_URL` values.
- Keep both secrets out of command output and evidence.

## Verify

Use an authorized shell. Send `GET` with `Authorization: Bearer $CRON_SECRET` to the endpoint. Expect HTTP 200 and `{"ok":true}`. A 503 means one or both server settings are missing; 401 means the bearer secret does not match; 502 means the database connection or query failed. An HTTP 404 means the route is not deployed at that origin. Record origin, status, response body, timestamp, and commit; never record the secret or database URL.

The workflow also has a manual-dispatch check in GitHub Actions. Run it only when repository access is authorized, then record the run result and workflow URL. The scheduled trigger itself is not verified by one manual run.

## Limits

A successful request proves that the configured database answered `SELECT 1` at that time. It does not prove future scheduled runs.
