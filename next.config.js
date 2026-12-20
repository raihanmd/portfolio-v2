import { withPayload } from "@payloadcms/next/withPayload";

/**
 * Run `build` or `dev` with `SKIP_ENV_VALIDATION` to skip env validation. This is especially useful
 * for Docker builds.
 */
await import("./src/env.js");

/** @type {import("next").NextConfig} */
const config = {
  output: "standalone",
  outputFileTracingIncludes: {
    // undici/ws are dynamically required by Payload runtime and aren't
    // captured by the standalone tracer; without them the payload routes
    // crash with MODULE_NOT_FOUND at runtime. Keys are normalized app paths
    // (route groups stripped, app/ prefix kept).
    "/app/graphql": ["./node_modules/undici/**/*", "./node_modules/ws/**/*"],
    "/app/graphql-playground": [
      "./node_modules/undici/**/*",
      "./node_modules/ws/**/*",
    ],
    "/app/api": ["./node_modules/undici/**/*", "./node_modules/ws/**/*"],
    "/app/admin": ["./node_modules/undici/**/*", "./node_modules/ws/**/*"],
    // next/og (ImageResponse) loads resvg/yoga wasm + the default Noto font
    // from its own compiled dir at runtime — not captured by the standalone
    // tracer, so crawlers hit a 502 on opengraph-image without this. (Brand
    // fonts + logo live in public/fonts + public/, which Docker copies.)
    "/app/til/opengraph-image": [
      "./node_modules/next/dist/compiled/@vercel/og/**/*",
    ],
    "/app/blog/opengraph-image": [
      "./node_modules/next/dist/compiled/@vercel/og/**/*",
    ],
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "img.youtube.com",
      },
      // Supabase Storage media. The explicit pattern comes from the env when
      // build args provide it; the wildcard keeps the optimizer working in
      // Docker builds where only runtime env is present.
      {
        protocol: "https",
        hostname: "**.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
      ...(process.env.SUPABASE_STORAGE_PUBLIC_URL
        ? [
            new URL(
              `${process.env.SUPABASE_STORAGE_PUBLIC_URL.replace(/\/$/, "")}/**`,
            ),
          ]
        : []),
    ],
  },
};

export default withPayload(config);
