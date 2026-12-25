import type { Metadata } from "next";
import Link from "next/link";
import { expiringDocuments } from "@/features/plant/application/assets";
import { getSettings } from "@/features/settings/application/settings";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../session";

export const metadata: Metadata = { title: "Expiring documents" };

export default async function Expiry() {
  const { scope } = await requireUser();
  if (!scope.permissions.has("asset.view")) return <h1>Not available to your role</h1>;
  const due = await expiringDocuments(db(), scope);
  const { warningDays } = await getSettings(db());
  const groups = [
    { title: "Expired", items: due.filter((d) => d.expired) },
    { title: `Due in ${warningDays} days`, items: due.filter((d) => !d.expired) },
  ];
  return (
    <>
      <h1>Documents</h1>
      {groups.map((group) => (
        <section key={group.title}>
          <h2>{group.title} ({group.items.length})</h2>
          <ul className="rows">
            {group.items.map((d) => (
              <li key={`${d.asset.id}-${d.document}`}>
                <Link href={`/assets/${d.asset.id}`}><strong>{d.document}</strong> · {d.asset.type} {d.asset.registration}</Link>
                <span>{d.date} · {d.asset.site || "No site"}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
