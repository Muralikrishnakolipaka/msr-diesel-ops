import Link from "next/link";

const PAGES = [["/analytics", "Overview"], ["/analytics/register", "Register"], ["/analytics/stock", "Stock and forecast"], ["/analytics/usage", "Usage"], ["/analytics/fleet", "Fleet and reporting"]] as const;

interface Props {
  here: (typeof PAGES)[number][0];
  sites: { id: number; name: string }[];
  siteId?: number;
  from?: string;
  to?: string;
  dates?: boolean;
}

export function AnalyticsTabs({ here }: { here: Props["here"] }) {
  return (
    <nav className="tabs" aria-label="Analytics">
      {PAGES.map(([href, label]) => <Link key={href} href={href} aria-current={href === here ? "page" : undefined}>{label}</Link>)}
    </nav>
  );
}

export function FilterBar({ here, sites, siteId, from, to, dates = true }: Props) {
  return (
    <>
      <AnalyticsTabs here={here} />
      <form className="form card filters" method="get">
        <label>Site
          <select name="site" defaultValue={siteId ?? ""}>
            <option value="">All my sites</option>
            {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        {dates && (
          <>
            <label>From<input type="date" name="from" defaultValue={from} /></label>
            <label>To<input type="date" name="to" defaultValue={to} /></label>
          </>
        )}
        <div className="filters__actions"><button className="button button--small">Show</button></div>
      </form>
    </>
  );
}
