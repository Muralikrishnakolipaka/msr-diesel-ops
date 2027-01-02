import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isPaymentUser, type Permission } from "@/features/identity/domain/permissions";
import { requireUser } from "../../session";

export const metadata: Metadata = { title: "How to use" };

type Topic = { title: string; needs?: Permission; open: { href: string; label: string }; steps: string[] };

const TOPICS: Topic[] = [
  {
    title: "Enter today's diesel report", needs: "report.create", open: { href: "/home", label: "Open Home" },
    steps: [
      "On Home, press your site. Use Previous day and Next day to change the date.",
      "Enter the diesel received. The first report for a site also asks for the diesel already in the tank.",
      "Press Add a line for each issue. Pick the machine from the register, then enter litres and the meter readings. For diesel not used by a machine, choose No machine and write the purpose.",
      "Check the Balance at the bottom. It is worked out for you; type Opening, Used or Balance only when the tank says otherwise.",
      "Press Save to finish later, or Save and submit to send it to the office. What you typed is kept on your device if the network drops.",
    ],
  },
  {
    title: "Check and verify reports", needs: "report.verify", open: { href: "/check", label: "Open DPR Review" },
    steps: [
      "DPR Review lists the reports waiting for you and the sites that have not submitted.",
      "Open a report, read anything listed under To check, then press Verify.",
      "To correct a submitted report, change it and write why you are changing it.",
    ],
  },
  {
    title: "Look back at diesel stock", needs: "report.view", open: { href: "/ledger", label: "Open Ledger" },
    steps: [
      "Choose the site and dates, then press Show to see opening, received, used and balance for each day.",
      "Open a day to print it or download it as Excel or PDF.",
    ],
  },
  {
    title: "Read the charts and forecasts", needs: "dashboard.view", open: { href: "/analytics", label: "Open Home" },
    steps: [
      "Home opens first for dashboard users. The buttons at the top show what is waiting for you.",
      "Under Vehicles and machinery, press a number to see those vehicles, for example the tippers with expired insurance.",
      "Under Reports, choose a report on the left. Download Excel or PDF saves what you see.",
      "Choose a site or period at the top right; the figures change at once. On Register, press a bar to narrow the list.",
      "Stock and forecast shows how many days of diesel are left and when to order.",
    ],
  },
  {
    title: "Machines and their documents", needs: "asset.view", open: { href: "/assets", label: "Open Asset" },
    steps: [
      "Search or filter the list, then press a number to open that machine.",
      "Documents lists insurance, fitness, permit, tax and pollution papers that have expired or are due soon.",
    ],
  },
  {
    title: "Add or import machines", needs: "asset.manage", open: { href: "/assets/import", label: "Open Import" },
    steps: [
      "For one machine, press Add a machine on the Asset page.",
      "For many, choose your Excel or CSV file, press Preview, read the problems listed, then press Import. Nothing is saved before that.",
    ],
  },
  {
    title: "Add people and reset passwords", needs: "user.manage", open: { href: "/users", label: "Open Users" },
    steps: [
      "Open Add a user, enter the mobile number, name, role and sites, then press Add user.",
      "Give them the temporary password shown. It is shown only once.",
      "If someone forgets their password or changes phone, open their name and press Reset password or Reset two-step sign-in.",
      "Deactivate someone temporarily, or Delete user to revoke sign-in access while retaining their historical records. Administrators can explicitly restore the same person from Deleted users with new credentials.",
    ],
  },
  {
    title: "Set up sites", needs: "site.manage", open: { href: "/sites", label: "Open Sites" },
    steps: ["Add each project site with a short code. Untick Site is open when work there ends."],
  },
  {
    title: "Decide what each role can do", needs: "role.manage", open: { href: "/roles", label: "Open Roles" },
    steps: ["Tick what a role may do and press Save role, or add a new role. Administrator always has everything."],
  },
  {
    title: "Settings", needs: "setting.manage", open: { href: "/settings", label: "Open Settings" },
    steps: ["Change the company name and logo, how many days before a report locks, and when to warn about documents, deliveries and unusual use."],
  },
  {
    title: "Get payment alerts on your phone", needs: "payment.view", open: { href: "/payments", label: "Open Payments" },
    steps: [
      "On an iPhone or iPad, first add the app to the Home Screen and open it from there.",
      "On Payments, press Notifications, then Turn on, and allow notifications when asked. Do this once on each device.",
      "An alert comes when payments wait for your approval, or one you submitted is reviewed. Press it to open the payment.",
      "Alerts stop when you sign out. Every notification is also in the list, whether or not an alert arrived.",
    ],
  },
  {
    title: "Keep the data safe", needs: "backup.run", open: { href: "/backups", label: "Open Backups" },
    steps: [
      "Add where backups go (S3 storage or Google Drive) and set the daily time.",
      "Press Back up now once, and check that History shows it worked.",
    ],
  },
];

export default async function Guide() {
  const { scope } = await requireUser();
  if (isPaymentUser(scope.roleName)) redirect("/payments");
  const topics = TOPICS.filter((topic) => !topic.needs || scope.permissions.has(topic.needs));
  return (
    <>
      <h1>How to use</h1>
      <p className="hint">Press a task to see its steps. You see the tasks your role allows.</p>
      <details className="panel guide" open>
        <summary>Signing in</summary>
        <ol>
          <li>Sign in with your mobile number and password. Change a temporary password when asked.</li>
          <li>On your own phone or computer, tick Keep me signed in and let the browser save your password. Leave it off on a shared one.</li>
          <li>Two-step sign-in is optional; you can enable it in your account menu for extra security.</li>
          <li>To install the app, open the menu under your name and press Install app. On an iPhone or iPad, press Share in the browser, then Add to Home Screen.</li>
          <li>Lost a phone? Open the menu under your name on another device and press Sign out of all devices. Then change your password.</li>
          <li>The moon or sun button at the top switches between light and dark.</li>
        </ol>
        <Link href="/change-password">Change password</Link>
      </details>
      {topics.map((topic) => (
        <details key={topic.title} className="panel guide">
          <summary>{topic.title}</summary>
          <ol>{topic.steps.map((step) => <li key={step}>{step}</li>)}</ol>
          <Link href={topic.open.href}>{topic.open.label}</Link>
        </details>
      ))}
    </>
  );
}
