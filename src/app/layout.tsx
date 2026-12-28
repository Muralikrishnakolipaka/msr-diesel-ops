import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";
import "./modern-theme.css";

const appFont = Inter({ variable: "--font-app", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "MSR Diesel Operations", template: "%s | MSR Diesel Operations" },
  description: "Daily diesel and machine records for M.S.R. Projects & Minerals sites.",
  icons: {
    icon: [{ url: "/images/msr-logo.png", type: "image/png", sizes: "any" }],
    shortcut: "/images/msr-logo.png",
    apple: "/images/msr-logo.png",
  },
  robots: { index: false, follow: false },
};

// Every page is rendered per request so it can carry that request's script nonce.
export const dynamic = "force-dynamic";

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Light unless the person chose dark with the switch.
  const theme = (await cookies()).get("theme")?.value === "dark" ? "dark" : "light";
  return (
    <html lang="en" className={appFont.variable} data-theme={theme} suppressHydrationWarning>
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
