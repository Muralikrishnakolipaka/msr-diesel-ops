import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AppNavigation, type AppLink } from "./app-navigation";
import { useDprReviewNotices } from "./dpr-review-notices";

vi.mock("./dpr-review-notices", async (importOriginal) => ({ ...await importOriginal<typeof import("./dpr-review-notices")>(), useDprReviewNotices: vi.fn((enabled: boolean) => ({ count: enabled ? 3 : 0, notices: [], dismiss: vi.fn() })) }));

vi.mock("next/navigation", () => ({ usePathname: () => "/payments", useRouter: () => ({refresh: vi.fn()}) }));

const links: AppLink[] = [
  { href: "/home", label: "My sites", icon: "home" },
  { href: "/analytics", label: "Home", icon: "analytics" },
  { href: "/payments", label: "Payments", icon: "payments" },
  { href: "/dpr", label: "DPR", icon: "dpr" },
  { href: "/check", label: "DPR Review", icon: "check" },
  { href: "/assets", label: "Asset", icon: "machines" },
];

describe("payment navigation", () => {
  it("keeps My sites, Home, Payments and DPR first on desktop and mobile", () => {
    const html = renderToStaticMarkup(<AppNavigation links={links} />);
    const navs = html.split("<nav").slice(1);
    expect(navs).toHaveLength(2);
    for (const nav of navs) {
      expect(nav.indexOf('href="/home"')).toBeLessThan(nav.indexOf('href="/analytics"'));
      expect(nav.indexOf('href="/analytics"')).toBeLessThan(nav.indexOf('href="/payments"'));
      expect(nav.indexOf('href="/payments"')).toBeLessThan(nav.indexOf('href="/dpr"'));
      expect(nav.match(/<a\b[^>]*href="\/payments"[^>]*>/)?.[0]).toContain('class="app-nav__item is-active"');
    }
    expect(navs[1]).toContain("DPR Review");
    expect(navs[0].match(/<a[^>]*href="\/check"[^>]*>.*?<\/a>/)?.[0]).toContain("3 pending DPRs");
    expect(navs[1].match(/<summary[^>]*>.*?<\/summary>/)?.[0]).toContain("3 pending DPRs");
    expect(html).toContain('data-nav-icon="payments"');
    expect(html).toContain(">My sites<");
    expect(html).toContain(">Home<");
  });

  it("keeps administration in Manage on desktop and More on mobile, with no duplicate dock", () => {
    const html = renderToStaticMarkup(<AppNavigation links={[...links, { href: "/users", label: "Users", icon: "users" }, { href: "/backups", label: "Backups", icon: "backups" }]} />);
    const navs = html.split("<nav").slice(1);
    expect(navs[0]).toContain(">Manage<");
    expect(navs[0]).toContain('href="/users"');
    expect(navs[1]).toContain('href="/users"');
    expect(navs[0]).toContain('href="/backups"');
    expect(navs[1]).toContain('href="/backups"');
    expect(html).not.toContain('class="app-dock"');
  });

  it("never shows reviewer counts or a notification popup without an authorized review link", () => {
    const html = renderToStaticMarkup(<AppNavigation links={links.filter(link => link.href !== "/check")} />);
    expect(useDprReviewNotices).toHaveBeenLastCalledWith(false);
    expect(html).not.toContain("pending DPRs");
    expect(html).not.toContain("dpr-review-notices");
  });
  it("does not show payments without an authorized link", () => {
    const html = renderToStaticMarkup(<AppNavigation links={links.filter(link => link.href !== "/payments")} />);
    expect(html).not.toContain('href="/payments"');
    expect(html).toContain(">DPR Review<");
  });
});
