import type { Metadata } from "next";
import { listSites } from "@/features/sites/application/sites";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../session";

export const metadata: Metadata = { title: "Home" };

export default async function Home() {
  const { scope } = await requireUser();
  const sites = (await listSites(db(), scope)).filter((site) => site.active);
  return (
    <>
      <h1>Your sites</h1>
      {sites.length === 0 ? (
        <p>No sites yet. An administrator adds them and gives you access.</p>
      ) : (
        <ul className="rows">
          {sites.map((site) => (
            <li key={site.id}><strong>{site.name}</strong><span>{site.code}</span></li>
          ))}
        </ul>
      )}
      <p className="hint">Daily diesel entry arrives in the next release.</p>
    </>
  );
}
