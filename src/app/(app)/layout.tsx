import { ChartTip } from "@/components/charts/chart-tip";
import Image from "next/image";
import Link from "next/link";
import { backupWarning } from "@/features/backup/application/runs";
import { COMPANY_SUBTITLE } from "@/features/settings/domain/branding";
import { getSettings } from "@/features/settings/application/settings";
import { db } from "@/infrastructure/db";
import { pushKeys } from "@/infrastructure/push-key";
import { isPaymentUser, type Permission } from "@/features/identity/domain/permissions";
import { AppNavigation, type AppLink } from "@/components/app/app-navigation";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { KeepAlerts } from "@/components/app/payment-alerts";
import { InstallApp } from "@/components/app/install-app";
import { signOut, signOutEverywhere } from "../(auth)/actions";
import { requireUser } from "../session";
import { homeOf } from "./home/home-of";
import "./insights.css";
import "./compact.css";
import "./review-notices.css";
import "./enterprise-v2.css";

const LINKS: (AppLink & { needs?: Permission; or?: Permission })[] = [
  { href: "/home", label: "Home", icon: "home" },
  { href: "/analytics", label: "Home", icon: "analytics", needs: "dashboard.view", or: "payment.view" },
  { href: "/payments", label: "Payments", icon: "payments", needs: "payment.view" },
  { href: "/dpr", label: "DPR", icon: "dpr", needs: "report.view" },
  { href: "/indents", label: "Indent", icon: "indents", needs: "indent.view" },
  { href: "/service", label: "Service", icon: "service", needs: "service.view" },
  { href: "/check", label: "DPR Review", icon: "check", needs: "report.verify" },
  { href: "/ledger", label: "Ledger", icon: "ledger", needs: "report.view" },
  { href: "/assets", label: "Asset", icon: "machines", needs: "asset.view" },
  { href: "/expiry", label: "Documents", icon: "documents", needs: "asset.view" },
  { href: "/charts", label: "Charts", icon: "charts", needs: "chart.manage" },
  { href: "/users", label: "Users", icon: "users", needs: "user.manage" },
  { href: "/roles", label: "Roles", icon: "roles", needs: "role.manage" },
  { href: "/sites", label: "Sites", icon: "sites", needs: "site.manage" },
  { href: "/lists", label: "Lists", icon: "lists", needs: "list.manage" },
  { href: "/fields", label: "Fields", icon: "fields", needs: "field.manage" },
  { href: "/activity", label: "Activity", icon: "activity", needs: "audit.view" },
  { href: "/backups", label: "Backups", icon: "backups", needs: "backup.run" },
  { href: "/settings", label: "Settings", icon: "settings", needs: "setting.manage" },
  { href: "/guide", label: "How to use", icon: "guide" },
];

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { scope, roleName, twoStepEnabled } = await requireUser();
  const paymentOnly = isPaymentUser(roleName);
  const { companyName } = await getSettings(db());
  const alertKeys = scope.permissions.has("payment.view") ? pushKeys() : null;
  const looksAfterBackups = scope.permissions.has("backup.run") || scope.permissions.has("backup.manage");
  const warning = looksAfterBackups ? await backupWarning(db()) : null;
  const home = homeOf(scope);
  // Analytics is the home page of everyone who does not enter reports, so they have no second "Home".
  const permitted = LINKS.filter((item) => !paymentOnly || item.href === "/payments").filter((item) => (item.href !== "/home" || home === "/home") && (item.href !== "/check" || scope.permissions.has("report.view"))).filter((item) => !item.needs || scope.permissions.has(item.needs) || (item.or && scope.permissions.has(item.or)));
  const hasDashboard=permitted.some(item=>item.href==="/analytics");
  const links=permitted.map(item=>item.href==="/home"&&hasDashboard?{...item,label:"My sites"}:item);
  const initials = scope.userName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toLocaleUpperCase()).join("");
  return (
    <>
      <header className="app-header wrap">
        <Link href={home} className="app-brand">
          <Image src="/logo" alt="" width={36} height={36} loading="eager" unoptimized />
          <span className="app-brand__copy"><strong>{companyName}</strong><small>{COMPANY_SUBTITLE}</small></span>
        </Link>
        <ChartTip />
        <AppNavigation links={links} />
        <div className="app-header__right">
          <ThemeToggle />
          <details className="profile-menu" data-menu>
            <summary aria-label={`Account menu for ${scope.userName}`}>
              <span className="profile-avatar" aria-hidden="true">{initials}</span>
              <span className="profile-menu__summary"><strong>{scope.userName}</strong><small>{roleName}</small></span>
              <svg className="profile-menu__chevron" aria-hidden="true" viewBox="0 0 16 16" fill="none"><path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </summary>
            <div className="profile-menu__panel">
              <div className="profile-menu__identity">
                <span className="profile-avatar profile-avatar--large" aria-hidden="true">{initials}</span>
                <span><strong>{scope.userName}</strong><small>{roleName}</small></span>
              </div>
              <div className="profile-menu__links">
                {!paymentOnly && <Link href="/guide">How to use</Link>}
                <Link href="/change-password">Change password</Link>
                {!twoStepEnabled && <Link href="/set-up-two-step">Optional two-step sign-in</Link>}
                {scope.permissions.has("user.manage") && <Link href="/users">Manage people</Link>}
                <InstallApp />
              </div>
              <form action={signOut}>
                <button className="profile-menu__signout">Sign out <span aria-hidden="true">↗</span></button>
              </form>
              <form action={signOutEverywhere}>
                <button className="profile-menu__signout profile-menu__signout--all">Sign out of all devices</button>
              </form>
            </div>
          </details>
        </div>
      </header>
      <main id="main" className="wrap page">
        {warning && <div className="notices"><p className="flags"><Link href="/backups">{warning}</Link></p></div>}
        {alertKeys && <KeepAlerts publicKey={alertKeys.publicKey} userId={scope.userId} />}
        {children}
      </main>
    </>
  );
}
