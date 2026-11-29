import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The ZIP code database is large, so keep it out of the server bundle.
  serverExternalPackages: ["zipcodes"],
};

export default nextConfig;
