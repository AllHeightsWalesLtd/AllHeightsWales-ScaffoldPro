import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: {
    // Server Actions are enabled by default in Next 15; kept explicit for clarity.
    serverActions: {
      bodySizeLimit: "2mb",
    },
  },
};

export default nextConfig;
