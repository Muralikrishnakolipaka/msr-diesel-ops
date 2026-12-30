"use client";

/** A filter form that applies itself: choosing something reloads the page's figures, so it needs no button. */
import Form from "next/form";
import { type ReactNode, useEffect, useRef } from "react";

type Field = HTMLInputElement | HTMLSelectElement;

export function AutoForm({ action, values, className, label, children }: { action: string; values: Record<string, string | undefined>; className?: string; label: string; children: ReactNode }) {
  const form = useRef<HTMLFormElement>(null);
  const known = JSON.stringify(values);
  // The fields keep focus between reloads, so they follow the address when it changes some other way.
  useEffect(() => {
    for (const [name, value] of Object.entries(JSON.parse(known) as Record<string, string | undefined>)) {
      const field = form.current?.elements.namedItem(name);
      if ((field instanceof HTMLInputElement || field instanceof HTMLSelectElement) && field.type !== "checkbox" && field !== document.activeElement) field.value = value ?? "";
    }
  }, [known]);
  return (
    <Form ref={form} action={action} scroll={false} className={className} aria-label={label}
      onChange={(event) => {
        const field = event.target as unknown as Field;
        if (field.type === "search" || field.type === "text") return;
        // A year still being typed is not a date yet.
        if (field.type === "date" && field.value && field.value < "2000") return;
        event.currentTarget.requestSubmit();
      }}
      onBlur={(event) => {
        const field = event.target as unknown as Field;
        if ((field.type === "search" || field.type === "text") && field.value !== (values[field.name] ?? "")) event.currentTarget.requestSubmit();
      }}>
      {children}
      <noscript><button className="button button--small">Apply</button></noscript>
    </Form>
  );
}
