"use client";

/** The list of reports as one field, for a phone. */
import { useRouter } from "next/navigation";

export function ReportPicker({ value, groups }: { value: string; groups: [string, [string, string][]][] }) {
  const router = useRouter();
  return (
    <select className="library__picker" aria-label="Report" value={value} onChange={(e) => router.push(e.target.value, { scroll: false })}>
      {groups.map(([group, list]) => <optgroup key={group} label={group}>{list.map(([href, name]) => <option key={href} value={href}>{name}</option>)}</optgroup>)}
    </select>
  );
}
