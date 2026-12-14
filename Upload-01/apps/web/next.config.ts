import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allow both localhost and 127.0.0.1 during development.
  allowedDevOrigins: ["127.0.0.1"],
  // Local ML runtime must stay a plain Node dependency (not bundled).
  serverExternalPackages: ["@huggingface/transformers", "onnxruntime-node", "sharp"],
  experimental: {
    agentFeedback: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
