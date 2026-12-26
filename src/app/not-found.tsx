import Link from "next/link";

export default function NotFound() {
  return (
    <main id="main" className="wrap page">
      <h1>Page not found</h1>
      <p>The address may be mistyped, or what it pointed to has been removed.</p>
      <Link className="button" href="/">Go to the start page</Link>
    </main>
  );
}
