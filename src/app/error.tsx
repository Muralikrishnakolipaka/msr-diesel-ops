"use client";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="main" className="wrap page">
      <h1>Something went wrong</h1>
      <p>Your last change may not have been saved. This can happen when the connection drops or too many requests are sent at once. Wait a moment and try again.</p>
      {error.digest && <p>If it keeps happening, give your administrator this reference: {error.digest}</p>}
      <button className="button" onClick={reset}>Try again</button>
    </main>
  );
}
