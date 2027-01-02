import type { MetadataRoute } from "next";
import { APP_DESCRIPTION, INSTALLED_APP_NAME } from "@/features/settings/domain/branding";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: INSTALLED_APP_NAME,
    short_name: INSTALLED_APP_NAME,
    description: APP_DESCRIPTION,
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
