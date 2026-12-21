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

  // node-postgres emits async "error" events on the client (e.g. when the
  // server drops a connection after socket setup). Without a listener Node
  // treats that as an uncaught exception and kills the whole Next.js server,
  // which surfaces as a plain-text proxy 502 instead of our JSON response.
  let clientError: Error | null = null;
  client.on("error", (error) => {
    clientError =
      error instanceof Error ? error : new Error("Database connection error");
    console.error("Supabase keepalive client error", describeFailure(error));
  });

  const failIfClientErrored = () => {
    if (clientError) throw new Error(clientError.message);
  };

  try {
    await client.connect();
    failIfClientErrored();
    await client.query("SELECT 1");
    failIfClientErrored();
    return Response.json({ ok: true });
  } catch (error) {
    const failure = describeFailure(clientError ?? error);
    console.error("Supabase keepalive database query failed", failure);
    return Response.json(
      { error: "Database query failed", ...failure },
      { status: 502 },
    );
  } finally {
    await client.end().catch(() => undefined);
  }
}
