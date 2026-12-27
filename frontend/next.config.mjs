import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

export default function config(phase) {
  const backendOrigin = process.env.MODELMIND_API_ORIGIN?.replace(/\/+$/, "");

  return {
    ...(phase === PHASE_DEVELOPMENT_SERVER ? { distDir: ".next-dev" } : {}),
    async redirects() { return [{ source: "/studio/admin", destination: "/admin", permanent: false }]; },
    async rewrites() {
      return backendOrigin
        ? [{ source: "/api/:path*", destination: `${backendOrigin}/api/:path*` }]
        : [];
    },
  };
}
