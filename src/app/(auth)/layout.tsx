import Image from "next/image";
import Link from "next/link";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main id="main" className="gate">
      <Link href="/" className="brand">
        <Image src="/images/msr-logo.png" alt="" width={40} height={40} />
        <span>M.S.R. Projects &amp; Minerals</span>
      </Link>
      <div className="gate__card">{children}</div>
    </main>
  );
}
