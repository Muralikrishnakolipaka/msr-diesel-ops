"use client";

/** Shown only when the page frame itself fails, so it brings its own document and no styles. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <main>
          <h1>Something went wrong</h1>
          <p>Wait a moment and try again.</p>
          {error.digest && <p>Reference for your administrator: {error.digest}</p>}
          <button onClick={reset}>Try again</button>
        </main>
      </body>
    </html>
  );
}
