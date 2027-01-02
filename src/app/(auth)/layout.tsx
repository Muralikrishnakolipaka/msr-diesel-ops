import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { COMPANY_SUBTITLE } from "@/features/settings/domain/branding";
import { getSettings } from "@/features/settings/application/settings";
import { db } from "@/infrastructure/db";

export default async function AuthLayout({ children }: LayoutProps<"/">) {
  await connection();
  const { companyName } = await getSettings(db());
  return (
    <main id="main" className="gate">
      <Link href="/" className="brand">
        <Image src="/logo" alt="" width={40} height={40} unoptimized />
        <span><strong>{companyName}</strong><small>{COMPANY_SUBTITLE}</small></span>
      </Link>
      <div className="gate__card">{children}</div>
      <ThemeToggle />
    </main>
  );
}
