import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Sign in" };

export default function SignIn() {
  return (
    <main id="main" className="notice wrap">
      <h1>Sign-in is coming</h1>
      <p>Accounts and sign-in arrive in the next release. There is nothing to enter yet.</p>
      <Link href="/" className="button">
        Back to the start page
      </Link>
    </main>
  );
}
