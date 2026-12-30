import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AppNavigation, type AppLink } from "./app-navigation";

vi.mock("next/navigation", () => ({ usePathname: () => "/payments" }));

const links: AppLink[] = [
  { href: "/home", label: "My sites", icon: "home" },
  { href: "/analytics", label: "Home", icon: "analytics" },
  { href: "/payments", label: "Daily Payments", icon: "payments" },
  { href: "/dpr", label: "DPR", icon: "dpr" },
  { href: "/check", label: "Office check", icon: "check" },
  { href: "/assets", label: "Machines", icon: "machines" },
];

describe("payment navigation", () => {
  it("keeps My sites, Home, Daily Payments and DPR first on desktop and mobile", () => {
    const html = renderToStaticMarkup(<AppNavigation links={links} />);
    const navs = html.split("<nav").slice(1);
    expect(navs).toHaveLength(2);
    for (const nav of navs) {
      expect(nav.indexOf('href="/home"')).toBeLessThan(nav.indexOf('href="/analytics"'));
      expect(nav.indexOf('href="/analytics"')).toBeLessThan(nav.indexOf('href="/payments"'));
      expect(nav.indexOf('href="/payments"')).toBeLessThan(nav.indexOf('href="/dpr"'));
      expect(nav.match(/<a\b[^>]*href="\/payments"[^>]*>/)?.[0]).toContain('class="app-nav__item is-active"');
    }
    expect(navs[1]).toContain("Office check");
    expect(html).toContain('data-nav-icon="payments"');
    expect(html).toContain(">My sites<");
    expect(html).toContain(">Home<");
  });

  it("does not show payments without an authorized link", () => {
    const html = renderToStaticMarkup(<AppNavigation links={links.filter(link => link.href !== "/payments")} />);
    expect(html).not.toContain('href="/payments"');
    expect(html).toContain(">Check<");
  });
});
