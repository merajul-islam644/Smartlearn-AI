import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // pdf-parse loads pdf.js internals at runtime; keep it out of the bundle.
  serverExternalPackages: ["pdf-parse"],
};

export default nextConfig;
