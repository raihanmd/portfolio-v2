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

function describeFailure(error: unknown) {
  if (!(error instanceof Error)) return { code: "UNKNOWN" };

  const code =
    "code" in error && typeof error.code === "string" ? error.code : "UNKNOWN";
  // Error messages can quote the connection string; strip anything URL-shaped.
  const reason = error.message
    .replace(/[a-z][a-z0-9+.-]*:\/\/\S+/gi, "<redacted-url>")
    .slice(0, 160);

  return { code, reason };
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

  const client = new Client({
    connectionString,
    connectionTimeoutMillis: 10_000,
  });

  try {
    await client.connect();
    await client.query("SELECT 1");
    return Response.json({ ok: true });
  } catch (error) {
    const failure = describeFailure(error);
    console.error("Supabase keepalive database query failed", failure);
    return Response.json(
      { error: "Database query failed", ...failure },
      { status: 502 },
    );
  } finally {
    await client.end().catch(() => undefined);
  }
}
