import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Nothing special needed. The Service Worker lives in /public/sw.js and is
  // served from the site root so its scope covers the whole app.
};

export default nextConfig;
