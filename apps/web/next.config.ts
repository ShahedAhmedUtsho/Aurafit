import path from "node:path";
import type { NextConfig } from "next";

// Server-side only: where Next.js forwards /api/* requests (same origin for cookies).
// Rewrites are fixed when the app is built, so API_URL must be set at build time
// (and at run time too, for server-side session checks in lib/server/session.ts).
const apiUrl = process.env.API_URL ?? "http://localhost:4000";

const nextConfig: NextConfig = {
  // The Docker image (apps/web/Dockerfile) sets NEXT_OUTPUT=standalone: a self-contained
  // server.js with only the files it needs. Vercel and `next start` use the normal output.
  ...(process.env.NEXT_OUTPUT === "standalone"
    ? {
        output: "standalone" as const,
        // Monorepo: trace files from the repository root so packages/shared is included.
        outputFileTracingRoot: path.join(import.meta.dirname, "../.."),
      }
    : {}),
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` }];
  },
};

export default nextConfig;
