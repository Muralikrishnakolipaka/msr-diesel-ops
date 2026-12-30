import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "../../session";
import { Boards } from "./boards";
import { FilterBar } from "./filter-bar";
import { filters } from "./filters";
import { PaymentsBoard } from "./payments-board";

export const metadata: Metadata = { title: "Analytics" };

export default async function Overview({ searchParams }: PageProps<"/analytics">) {
  const { scope } = await requireUser();
  const diesel = scope.permissions.has("dashboard.view");
  const payments = scope.permissions.has("payment.view");
  if (!diesel && !payments) return <h1>Not available to your role</h1>;
  const { sites, range, chosen } = await filters(scope, await searchParams);
  return (
    <>
      <h1>Analytics</h1>
      {diesel ? <FilterBar here="/analytics" sites={sites} siteId={range.siteId} from={chosen.from} to={chosen.to} /> : null}
      {payments && <PaymentsBoard scope={scope} siteId={range.siteId} from={chosen.from} to={chosen.to} />}
      {diesel && (
        <>
          <h2>Diesel and machines</h2>
          <p className="hint">Without dates, each chart covers its own period. <Link href="/ledger">Open the ledger</Link> for the reports behind the stock figures.</p>
          <Boards scope={scope} chosen={{ ...chosen, siteId: range.siteId }} />
        </>
      )}
    </>
  );
}
