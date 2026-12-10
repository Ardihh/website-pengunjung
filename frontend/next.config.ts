import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Output standalone untuk image Docker yang ringan di perangkat edge
  output: "standalone",
  poweredByHeader: false,
};

export default nextConfig;
