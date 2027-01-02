"use client";

import Link from "next/link";
import {
  House,
  IndianRupee,
  ClipboardCheck,
  ClipboardList,
  PackageSearch,
  Wrench,
  Fuel,
  Truck,
  Files,
  ChartColumnIncreasing,
  UsersRound,
  ShieldCheck,
  MapPin,
  MapPinned,
  ListChecks,
  SlidersHorizontal,
  Activity,
  DatabaseBackup,
  Settings,
  BookOpen,
  type LucideIcon,
} from "lucide-react";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { DprReviewToast, ReviewBadge, useDprReviewNotices } from "./dpr-review-notices";

export type AppLink = {
  href: string;
  label: string;
  icon: "home" | "payments" | "dpr" | "indents" | "service" | "analytics" | "check" | "ledger" | "machines" | "documents" | "charts" | "users" | "roles" | "sites" | "lists" | "fields" | "activity" | "backups" | "settings" | "guide";
};

const mainHrefs = new Set(["/home", "/payments", "/dpr", "/analytics", "/indents", "/service", "/check", "/ledger", "/assets"]);
const mobileHrefs = new Set(["/home", "/payments", "/dpr", "/analytics", "/check", "/assets"]);

const iconMap = {
  home: MapPinned,
  payments: IndianRupee,
  dpr: ClipboardList,
  indents: PackageSearch,
  service: Wrench,
  analytics: House,
  check: ClipboardCheck,
  ledger: Fuel,
  machines: Truck,
  documents: Files,
  charts: ChartColumnIncreasing,
  users: UsersRound,
  roles: ShieldCheck,
  sites: MapPin,
  lists: ListChecks,
  fields: SlidersHorizontal,
  activity: Activity,
  backups: DatabaseBackup,
  settings: Settings,
  guide: BookOpen,
} satisfies Record<AppLink["icon"], LucideIcon>;

function NavIcon({ name }: { name: AppLink["icon"] }) {
  const Icon = iconMap[name];

  return (
    <Icon
      className="app-nav__icon"
      data-nav-icon={name}
      size={20}
      strokeWidth={1.9}
      aria-hidden="true"
    />
  );
}

/** Closes every open menu when a link in it is chosen, the page outside is pressed, or Escape is pressed. */
function useClosingMenus() {
  useEffect(() => {
    const openMenus = () => document.querySelectorAll<HTMLDetailsElement>("details[data-menu][open]");
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element;
      for (const menu of openMenus()) if (!menu.contains(target) || target.closest("a")) menu.open = false;
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      for (const menu of openMenus()) {
        menu.open = false;
        menu.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);
}

function Item({ item, active, pending = 0 }: { item: AppLink; active: boolean; pending?: number }) {
  return (
    <Link href={item.href} className={active ? "app-nav__item is-active" : "app-nav__item"} aria-current={active ? "page" : undefined}>
      <NavIcon name={item.icon} />
      <span>{item.label}</span>
      {item.href === "/check" && <ReviewBadge count={pending} />}
    </Link>
  );
}

export function AppNavigation({ links }: { links: AppLink[] }) {
  const pathname = usePathname();
  // A site's daily report belongs to whichever page this person starts from.
  const start = links.some((item) => item.href === "/dpr") ? "/dpr" : links.some((item) => item.href === "/home") ? "/home" : "/analytics";
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`) || (href === start && pathname.startsWith("/reports/"));
  const primary = links.filter((item) => mainHrefs.has(item.href));
  const secondary = links.filter((item) => !mainHrefs.has(item.href));
  const canReview = links.some(item => item.href === "/check");
  const { count, notices, dismiss } = useDprReviewNotices(canReview);
  const mobile = links.filter(item => mobileHrefs.has(item.href)).slice(0, 4);
  const overflow = links.filter((item) => !mobile.includes(item));
  useClosingMenus();
  const holdsCurrent = (items: AppLink[]) => (items.some((item) => active(item.href)) ? "app-nav__summary is-current" : "app-nav__summary");

  return (
    <>
      <nav className="app-nav app-nav--desktop wrap" aria-label="Main navigation">
        <div className="app-nav__primary">
          {primary.map((item) => <Item key={item.href} item={item} active={active(item.href)} pending={count} />)}
        </div>
        {secondary.length > 0 && (
          <details className="app-nav__more" data-menu>
            <summary className={holdsCurrent(secondary)}><span className="app-nav__more-dots" aria-hidden="true">•••</span><span>Manage</span><span className="app-nav__chevron" aria-hidden="true" /></summary>
            <div className="app-nav__menu">
              <p className="app-nav__menu-label">Administration</p>
              {secondary.map((item) => <Item key={item.href} item={item} active={active(item.href)} pending={count} />)}
            </div>
          </details>
        )}
      </nav>

      {/* Cadra's floating dock: on wide screens the administration pages sit here instead of under "Manage". */}
      {secondary.length > 0 && (
        <aside className="app-dock" aria-label="Administration shortcuts">
          {secondary.map((item) => (
            <Link key={item.href} href={item.href} className="app-dock__btn" aria-label={item.label} aria-current={active(item.href) ? "page" : undefined}>
              <NavIcon name={item.icon} />
              <span className="app-dock__tip" aria-hidden="true">{item.label}</span>
            </Link>
          ))}
        </aside>
      )}

      <nav className="app-nav app-nav--mobile" aria-label="Main navigation">
        <div className="app-nav__mobile-items">
          {mobile.map((item) => <Item key={item.href} item={item} active={active(item.href)} pending={count} />)}
        </div>
        <details className="app-nav__more app-nav__more--mobile" data-menu>
          <summary className={holdsCurrent(overflow)}><span className="app-nav__more-dots" aria-hidden="true">•••</span><span>More</span>{overflow.some(item => item.href === "/check") && <ReviewBadge count={count} />}</summary>
          <div className="app-nav__menu">
            <p className="app-nav__menu-label">More</p>
            {overflow.map((item) => <Item key={item.href} item={item} active={active(item.href)} pending={count} />)}
          </div>
        </details>
      </nav>
      {canReview && <DprReviewToast notices={notices} dismiss={dismiss} />}
    </>
  );
}
