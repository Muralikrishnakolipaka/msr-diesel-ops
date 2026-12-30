import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "../../../session";
import { AnalyticsHead } from "../filter-bar";
import { filters } from "../filters";
import { Boards } from "../saved-boards";

export const metadata: Metadata = { title: "My charts" };

export default async function SavedBoards({ searchParams }: PageProps<"/analytics/boards">) {
  const { scope } = await requireUser();
  if (!scope.permissions.has("dashboard.view")) return <h1>Not available to your role</h1>;
  const chosen = await filters(scope, await searchParams);
  return (
    <>
      <AnalyticsHead scope={scope} here="/analytics/boards" title="My charts" chosen={chosen} side={scope.permissions.has("chart.manage") ? <Link href="/charts" className="button button--small">Build a chart</Link> : null} />
      <Boards scope={scope} chosen={chosen.range} />
    </>
  );
}
