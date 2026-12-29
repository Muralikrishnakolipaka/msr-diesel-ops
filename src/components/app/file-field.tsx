"use client";

import { useEffect, useId, useRef, useState } from "react";

const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

/**
 * A file picker that looks like one. The native input covers the whole area, so clicking, dragging a
 * file onto it, the keyboard and `required` all behave as the browser provides them.
 */
export function FileField({
  label,
  hint,
  onFile,
  ...input
}: {
  label: string;
  hint: string;
  onFile?: (file: File | null) => void;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "onChange">) {
  const [file, setFile] = useState<File | null>(null);
  const [over, setOver] = useState(false);
  const id = useId();
  const ref = useRef<HTMLInputElement>(null);

  // A form that resets after saving empties the input; the name shown must go with it.
  useEffect(() => {
    const form = ref.current?.form;
    const clear = () => setFile(null);
    form?.addEventListener("reset", clear);
    return () => form?.removeEventListener("reset", clear);
  }, []);

  return (
    <label className="filefield">
      {label}
      <span className="filefield__box" data-over={over || undefined} data-chosen={file ? true : undefined}>
        <input
          {...input}
          ref={ref}
          type="file"
          aria-label={label}
          aria-describedby={id}
          onDragEnter={() => setOver(true)}
          onDragLeave={() => setOver(false)}
          onDrop={() => setOver(false)}
          onChange={(e) => {
            const chosen = e.currentTarget.files?.[0] ?? null;
            setFile(chosen);
            onFile?.(chosen);
          }}
        />
        <span className="button button--quiet" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 16V4m0 0L7 9m5-5 5 5M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2" />
          </svg>
          {file ? "Change file" : "Choose file"}
        </span>
        <span className="filefield__text" id={id} aria-live="polite">
          {file ? <><strong>{file.name}</strong> {size(file.size)}</> : hint}
        </span>
      </span>
    </label>
  );
}
