import Link from "next/link";

const PAGES = [["/analytics", "Overview"], ["/analytics/stock", "Stock and forecast"], ["/analytics/usage", "Usage"], ["/analytics/fleet", "Fleet and reporting"]] as const;

interface Props {
  here: (typeof PAGES)[number][0];
  sites: { id: number; name: string }[];
  siteId?: number;
  from?: string;
  to?: string;
  dates?: boolean;
}

export function FilterBar({ here, sites, siteId, from, to, dates = true }: Props) {
  return (
    <>
      <nav className="tabs" aria-label="Analytics">
        {PAGES.map(([href, label]) => <Link key={href} href={href} aria-current={href === here ? "page" : undefined}>{label}</Link>)}
      </nav>
      <form className="form card grid2" method="get">
        <label className={dates ? "" : "wide"}>Site
          <select name="site" defaultValue={siteId ?? ""}>
            <option value="">All my sites</option>
            {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        {dates && (
          <>
            <span />
            <label>From<input type="date" name="from" defaultValue={from} /></label>
            <label>To<input type="date" name="to" defaultValue={to} /></label>
          </>
        )}
        <button className="button">Show</button>
      </form>
    </>
  );
}
