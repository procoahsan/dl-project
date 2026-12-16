import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: { unoptimized: true },
  outputFileTracingExcludes: { "*": ["inputs/**", ".venv/**", ".cache/**", "importer/**"] },
};

export default nextConfig;
