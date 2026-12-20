import { createHash, timingSafeEqual } from "node:crypto";
import { Client } from "pg";

export const dynamic = "force-dynamic";

function matchesCronSecret(request: Request, secret: string) {
  const authorization = request.headers.get("authorization") ?? "";
  const supplied = authorization.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length)
    : "";
  const expectedHash = createHash("sha256").update(secret).digest();
  const suppliedHash = createHash("sha256").update(supplied).digest();

  return timingSafeEqual(expectedHash, suppliedHash);
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const connectionString = process.env.SUPABASE_KEEPALIVE_DATABASE_URL;

  if (!secret || !connectionString) {
    return Response.json(
      { error: "Keepalive is not configured" },
      { status: 503 },
    );
  }

  if (!matchesCronSecret(request, secret)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const client = new Client({ connectionString });

  try {
    await client.connect();
    await client.query("SELECT 1");
    return Response.json({ ok: true });
  } catch {
    console.error("Supabase keepalive database query failed");
    return Response.json({ error: "Database query failed" }, { status: 502 });
  } finally {
    await client.end().catch(() => undefined);
  }
}
