"use client";

import { SlidersHorizontal, ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

/** Only the phone layout collapses filters; the existing desktop/tablet form stays visible. */
export function DirectorFilters({ context, children }: { context: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return <div className="pay-queue-filters" data-open={open}>
    <div className="pay-queue-filter-bar">
      <p className="pay-queue-filter-context">{context}</p>
      <button type="button" className="button button--quiet pay-queue-filter-toggle"
        aria-label="Search and filters" aria-expanded={open} aria-controls={id}
        onClick={() => setOpen(v => !v)}>
        <SlidersHorizontal size={16} aria-hidden="true"/> Filters <ChevronDown size={14} aria-hidden="true"/>
      </button>
    </div>
    <div className="pay-queue-filter-body" id={id}>{children}</div>
  </div>;
}
