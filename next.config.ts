import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep Node's built-in SQLite module on the server only
  serverExternalPackages: ["node:sqlite"],
};

export default nextConfig;
