import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  /** Masque le badge « N » Next.js en dev ; le logo Upsilon est affiché via `DevUpsilonCorner`. */
  devIndicators: false
};

export default nextConfig;
