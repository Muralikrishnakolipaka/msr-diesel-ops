import Image from "next/image";
import Link from "next/link";
import { getSettings } from "@/features/settings/application/settings";
import { db } from "@/infrastructure/db";
import type { Permission } from "@/features/identity/domain/permissions";
import { signOut } from "../(auth)/actions";
import { requireUser } from "../session";

const LINKS: { href: "/home" | "/activity" | "/settings" | "/analytics" | "/charts" | "/check" | "/ledger" | "/assets" | "/expiry" | "/fields" | "/users" | "/roles" | "/sites" | "/lists"; label: string; needs?: Permission }[] = [
  { href: "/home", label: "Home" },
  { href: "/analytics", label: "Analytics", needs: "dashboard.view" },
  { href: "/check", label: "Office check", needs: "report.verify" },
  { href: "/ledger", label: "Ledger", needs: "report.view" },
  { href: "/assets", label: "Machines", needs: "asset.view" },
  { href: "/expiry", label: "Documents", needs: "asset.view" },
  { href: "/charts", label: "Charts", needs: "chart.manage" },
  { href: "/users", label: "Users", needs: "user.manage" },
  { href: "/roles", label: "Roles", needs: "role.manage" },
  { href: "/sites", label: "Sites", needs: "site.manage" },
  { href: "/lists", label: "Lists", needs: "list.manage" },
  { href: "/fields", label: "Fields", needs: "field.manage" },
  { href: "/activity", label: "Activity", needs: "audit.view" },
  { href: "/settings", label: "Settings", needs: "setting.manage" },
];

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { scope, roleName, twoStepEnabled, twoStepDueAt } = await requireUser();
  const { companyName } = await getSettings(db());
  return (
    <>
      <header className="bar wrap">
        <Link href="/home" className="brand">
          <Image src="/logo" alt={companyName} width={40} height={40} unoptimized />
          <span>{scope.userName}<small>{roleName}</small></span>
        </Link>
        <form action={signOut}>
          <button className="button button--quiet button--small">Sign out</button>
        </form>
      </header>
      <nav className="tabs wrap" aria-label="Main">
        {LINKS.filter((l) => !l.needs || scope.permissions.has(l.needs)).map((l) => (
          <Link key={l.href} href={l.href}>{l.label}</Link>
        ))}
      </nav>
      <main id="main" className="wrap page">
        {!twoStepEnabled && twoStepDueAt && (
          <p className="flags">
            <Link href="/set-up-two-step">Set up two-step sign-in</Link> by {twoStepDueAt.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" })}.
          </p>
        )}
        {children}
      </main>
    </>
  );
}
