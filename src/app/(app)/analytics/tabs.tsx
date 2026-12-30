"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

export function Tabs({ tabs, here }: { tabs: { href: string; label: string; page: string }[]; here: string }) {
  const current = useRef<HTMLAnchorElement>(null);
  // On a phone the tabs are one sliding row; keep the open one in view.
  useEffect(() => {
    const tab = current.current;
    const row = tab?.parentElement;
    if (tab && row) row.scrollLeft = tab.offsetLeft - (row.clientWidth - tab.clientWidth) / 2;
  }, [here]);
  return (
    <nav className="tabs" aria-label="Home dashboard views">
      {tabs.map((t) => <Link key={t.page} ref={t.page === here ? current : undefined} href={t.href} aria-current={t.page === here ? "page" : undefined}>{t.label}</Link>)}
    </nav>
  );
}
