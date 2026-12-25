import type { Metadata } from "next";
import { ActionForm } from "@/components/app/action-form";
import { listItems } from "@/features/operations/application/lists";
import { type ListKey, LISTS } from "@/features/operations/domain/lists";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../session";
import { addItem, setItemActive } from "./actions";

export const metadata: Metadata = { title: "Lists" };

export default async function Lists() {
  const { scope } = await requireUser();
  if (!scope.permissions.has("list.manage")) return <h1>Not available to your role</h1>;
  const lists = await Promise.all(
    (Object.keys(LISTS) as ListKey[]).map(async (key) => ({ key, items: await listItems(db(), scope, key) })),
  );
  return (
    <>
      <h1>Lists</h1>
      {lists.map(({ key, items }) => (
        <details key={key} className="panel">
          <summary><strong>{LISTS[key]}</strong><span>{items.filter((i) => i.active).length} offered</span></summary>
          <ActionForm action={addItem.bind(null, key)} submit="Add">
            <label>New entry<input name="label" required maxLength={60} autoComplete="off" /></label>
          </ActionForm>
          <ul className="rows">
            {items.map((item) => (
              <li key={item.id}>
                <span>{item.label}{item.active ? "" : " (not offered)"}</span>
                <ActionForm action={setItemActive.bind(null, item.id, !item.active)} submit={item.active ? "Stop offering" : "Offer again"} quiet />
              </li>
            ))}
          </ul>
        </details>
      ))}
    </>
  );
}
