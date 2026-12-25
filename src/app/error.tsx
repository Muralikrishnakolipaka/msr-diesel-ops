"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="main" className="wrap page">
      <h1>Something went wrong</h1>
      <p>Your last change may not have been saved. Try again, and if it keeps happening tell your administrator.</p>
      <button className="button" onClick={reset}>Try again</button>
    </main>
  );
}
