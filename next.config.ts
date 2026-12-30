import type { NextConfig } from "next";

// The Content-Security-Policy is set per request in src/proxy.ts.
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Without 127.0.0.1 here, `next dev` sends no scripts to it and signing in only reloads the page.
  allowedDevOrigins: ["127.0.0.1", ...(process.env.ALLOWED_DEV_ORIGIN ? [process.env.ALLOWED_DEV_ORIGIN] : [])],
  output: "standalone",
  serverExternalPackages: ["pdfmake"],
  outputFileTracingIncludes: {
    "/**/excel": [
      "./node_modules/@expo-google-fonts/noto-sans-telugu/{400Regular,700Bold}/*.ttf",
      "./node_modules/@expo-google-fonts/noto-sans-devanagari/{400Regular,700Bold}/*.ttf",
      "./node_modules/@expo-google-fonts/noto-sans-telugu/LICENSE_FONT",
      "./node_modules/@expo-google-fonts/noto-sans-devanagari/LICENSE_FONT",
    ],
  },
  // Room for the register import; every other form is far smaller.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  turbopack: {
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
