import type { Metadata, Viewport } from "next";
import { Urbanist } from "next/font/google";
import "./globals.css";

const urbanist = Urbanist({ variable: "--font-urbanist", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "MSR Diesel Operations", template: "%s | MSR Diesel Operations" },
  description: "Daily diesel and machine records for M.S.R. Projects & Minerals sites.",
  icons: { icon: "/images/msr-logo.png" },
  robots: { index: false, follow: false },
};

// Every page is rendered per request so it can carry that request's script nonce.
export const dynamic = "force-dynamic";

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={urbanist.variable}>
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
