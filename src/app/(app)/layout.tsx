import Image from "next/image";
import Link from "next/link";
import type { Permission } from "@/features/identity/domain/permissions";
import { signOut } from "../(auth)/actions";
import { requireUser } from "../session";

const LINKS: { href: "/home" | "/analytics" | "/charts" | "/check" | "/ledger" | "/assets" | "/expiry" | "/fields" | "/users" | "/roles" | "/sites" | "/lists"; label: string; needs?: Permission }[] = [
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
];

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { scope, roleName } = await requireUser();
  return (
    <>
      <header className="bar wrap">
        <Link href="/home" className="brand">
          <Image src="/images/msr-logo.png" alt="M.S.R. Projects & Minerals" width={40} height={40} />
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
      <main id="main" className="wrap page">{children}</main>
    </>
  );
}
