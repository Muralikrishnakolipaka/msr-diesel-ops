import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "MSR Diesel Operations",
    short_name: "MSR Diesel",
    description: "Daily diesel and machine records for M.S.R. Projects & Minerals sites.",
    start_url: "/home",
    scope: "/",
    display: "standalone",
    background_color: "#efefec",
    theme_color: "#efefec",
    lang: "en",
    icons: [
      { src: "/images/app-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/images/app-icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/images/app-icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
