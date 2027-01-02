import type { Metadata, Viewport } from "next";
import { Urbanist } from "next/font/google";
import { cookies } from "next/headers";
import { RegisterWorker } from "@/components/app/install-app";
import { APP_DESCRIPTION, COMPANY_NAME, INSTALLED_APP_NAME } from "@/features/settings/domain/branding";
import "./globals.css";

const appFont = Urbanist({ variable: "--font-app", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: COMPANY_NAME, template: `%s | ${COMPANY_NAME}` },
  description: APP_DESCRIPTION,
  applicationName: INSTALLED_APP_NAME,
  icons: {
    icon: [{ url: "/images/msr-logo.png", type: "image/png", sizes: "any" }],
    shortcut: "/images/msr-logo.png",
    apple: "/images/app-icon-180.png",
  },
  appleWebApp: { capable: true, title: INSTALLED_APP_NAME, statusBarStyle: "default" },
  robots: { index: false, follow: false },
};

// Every page is rendered per request so it can carry that request's script nonce.
export const dynamic = "force-dynamic";

const isDark = async () => (await cookies()).get("theme")?.value === "dark";

/** Colours the installed app's title bar like the page under it. */
export async function generateViewport(): Promise<Viewport> {
  return { width: "device-width", initialScale: 1, themeColor: (await isDark()) ? "#0b0b0b" : "#efefec" };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Light unless the person chose dark with the switch.
  const theme = (await isDark()) ? "dark" : "light";
  return (
    <html lang="en" className={appFont.variable} data-theme={theme} suppressHydrationWarning>
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        {children}
        <RegisterWorker />
      </body>
    </html>
  );
}
