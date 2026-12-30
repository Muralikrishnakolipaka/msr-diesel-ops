import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "../../session";
import { Boards } from "./boards";
import { FilterBar } from "./filter-bar";
import { filters } from "./filters";

export const metadata: Metadata = { title: "Analytics" };

export default async function Overview({ searchParams }: PageProps<"/analytics">) {
  const { scope } = await requireUser();
  if (!scope.permissions.has("dashboard.view")) return <h1>Not available to your role</h1>;
  const { sites, range, chosen } = await filters(scope, await searchParams);
  return (
    <>
      <h1>Analytics</h1>
      <FilterBar here="/analytics" sites={sites} siteId={range.siteId} from={chosen.from} to={chosen.to} />
      <p className="hint">Without dates, each chart covers its own period. <Link href="/ledger">Open the ledger</Link> for the reports behind the stock figures.</p>
      <Boards scope={scope} chosen={{ ...chosen, siteId: range.siteId }} />
    </>
  );
}
