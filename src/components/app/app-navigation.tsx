"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

export type AppLink = {
  href: string;
  label: string;
  icon: "home" | "analytics" | "check" | "ledger" | "machines" | "documents" | "charts" | "users" | "roles" | "sites" | "lists" | "fields" | "activity" | "backups" | "settings" | "guide";
};

const mainHrefs = new Set(["/home", "/analytics", "/check", "/ledger", "/assets"]);
const mobileHrefs = new Set(["/home", "/analytics", "/check", "/assets"]);

const paths: Record<AppLink["icon"], string> = {
  guide: "M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5Zm0 0v13",
  home: "M3 10.5 12 3l9 7.5M5.5 9v11h13V9M9 20v-6h6v6",
  analytics: "M4 19V5m0 14h16M8 16v-4m4 4V8m4 8v-7",
  check: "m5 12 4 4L19 6",
  ledger: "M5 4.5h14v15H5zM8 8h8M8 11.5h8M8 15h5",
  machines: "M3 7h11v10H3zM14 10h4l3 3v4h-7zM7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm11 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
  documents: "M6 3.5h8l4 4V20H6zM14 3.5V8h4M9 12h6M9 15.5h6",
  charts: "M4 19V5m0 14h16M7 15l4-4 3 2 5-6",
  users: "M16 20v-1.5a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4V20m6-9a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm7-6a4 4 0 0 1 0 7m3 8v-1.5a4 4 0 0 0-3-3.87",
  roles: "M12 3 4.5 6v5.5c0 4.4 3.2 7.8 7.5 9.5 4.3-1.7 7.5-5.1 7.5-9.5V6zM9 12l2 2 4-4",
  sites: "M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0ZM12 10h.01",
  lists: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  fields: "M4 7h16M4 17h16M9 7v10m6-10v10",
  activity: "M3 12h4l3-8 4 16 3-8h4",
  backups: "M12 16V5m0 0-4 4m4-4 4 4M5 19h14",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1",
};

function NavIcon({ name }: { name: AppLink["icon"] }) {
  return (
    <svg className="app-nav__icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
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

function Item({ item, active, compact = false }: { item: AppLink; active: boolean; compact?: boolean }) {
  return (
    <Link href={item.href} className={active ? "app-nav__item is-active" : "app-nav__item"} aria-current={active ? "page" : undefined}>
      <NavIcon name={item.icon} />
      <span>{compact && item.label === "Office check" ? "Check" : item.label}</span>
    </Link>
  );
}

export function AppNavigation({ links }: { links: AppLink[] }) {
  const pathname = usePathname();
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`) || (href === "/home" && pathname.startsWith("/reports/"));
  const primary = links.filter((item) => mainHrefs.has(item.href));
  const secondary = links.filter((item) => !mainHrefs.has(item.href));
  const mobile = links.filter((item) => mobileHrefs.has(item.href));
  const overflow = links.filter((item) => !mobileHrefs.has(item.href));
  useClosingMenus();
  const holdsCurrent = (items: AppLink[]) => (items.some((item) => active(item.href)) ? "app-nav__summary is-current" : "app-nav__summary");

  return (
    <>
      <nav className="app-nav app-nav--desktop wrap" aria-label="Main navigation">
        <div className="app-nav__primary">
          {primary.map((item) => <Item key={item.href} item={item} active={active(item.href)} />)}
        </div>
        {secondary.length > 0 && (
          <details className="app-nav__more" data-menu>
            <summary className={holdsCurrent(secondary)}><span className="app-nav__more-dots" aria-hidden="true">•••</span><span>Manage</span><span className="app-nav__chevron" aria-hidden="true" /></summary>
            <div className="app-nav__menu">
              <p className="app-nav__menu-label">Administration</p>
              {secondary.map((item) => <Item key={item.href} item={item} active={active(item.href)} />)}
            </div>
          </details>
        )}
      </nav>

      <nav className="app-nav app-nav--mobile" aria-label="Main navigation">
        <div className="app-nav__mobile-items">
          {mobile.map((item) => <Item key={item.href} item={item} active={active(item.href)} compact />)}
        </div>
        <details className="app-nav__more app-nav__more--mobile" data-menu>
          <summary className={holdsCurrent(overflow)}><span className="app-nav__more-dots" aria-hidden="true">•••</span><span>More</span></summary>
          <div className="app-nav__menu">
            <p className="app-nav__menu-label">More</p>
            {overflow.map((item) => <Item key={item.href} item={item} active={active(item.href)} />)}
          </div>
        </details>
      </nav>
    </>
  );
}
