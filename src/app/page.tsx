import Image from "next/image";
import Link from "next/link";
import { Reveal } from "@/components/landing/reveal";
import { TankDemo } from "@/components/landing/tank-demo";
import "./landing.css";

const today = [
  { name: "Daily diesel report", text: "Deliveries in, litres out to each vehicle and machine, meter readings, trips and tonnes." },
  { name: "Tank balance", text: "Worked out from yesterday, so nobody types an opening figure." },
  { name: "Machine register", text: "Every vehicle and machine by site, loaded from your Excel sheet." },
  { name: "Papers due", text: "Insurance, fitness, tax, permit and pollution dates before they lapse." },
  { name: "Charts and forecasts", text: "Use by site and machine, expected run-out date, and charts you build yourself." },
  { name: "Office check", text: "Submitted reports are verified, and every change is kept in the activity log." },
];

const planned = [
  { tag: "GPS", name: "Where each machine is", text: "Position and route of vehicles, with an alert when one leaves its site." },
  { tag: "GPS", name: "Distance and running hours", text: "Filled from the tracker, to compare with what was written down." },
  { tag: "IoT", name: "Tank level sensor", text: "The site tank read directly, next to the calculated balance." },
  { tag: "IoT", name: "Flow meter at the pump", text: "Litres recorded as they are dispensed, against each machine." },
  { tag: "IoT", name: "Sudden drop alerts", text: "A warning when fuel falls while nothing is being issued." },
];

const steps = [
  { when: "Morning", text: "Open today's report. The opening stock is already there." },
  { when: "Through the day", text: "Add deliveries, each vehicle's litres and any breakdown." },
  { when: "Evening", text: "Check what is left against the dip, submit, and the office verifies it." },
];

/* Illustrative week, not company data. */
const week = [620, 760, 690, 910, 840, 1020, 900];
const x = (i: number) => (i / (week.length - 1)) * 300;
const y = (v: number) => 90 - (v / 1100) * 82;
const line = week.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");

export default function Home() {
  return (
    <div className="lp">
      <Reveal />
      <header className="lp-bar">
        <div className="wrap">
          <Link href="/" className="brand">
            <Image src="/images/msr-logo.png" alt="" width={40} height={40} priority />
            <span><strong>MSR Diesel Ops</strong><small>M.S.R. Projects &amp; Minerals</small></span>
          </Link>
          <nav aria-label="Page">
            <a href="#today">Features</a>
            <a href="#next">Coming next</a>
            <a href="#day">How it works</a>
          </nav>
          <Link href="/sign-in" className="lp-cta lp-cta--small">Sign in</Link>
        </div>
      </header>

      <main id="main">
        <section className="lp-hero wrap">
          <div>
            <p className="lp-chip"><i aria-hidden="true" /> Diesel and fleet records · GPS and IoT coming</p>
            <h1>Precise diesel control.<br /><span>Every litre seen.</span></h1>
            <p className="lp-lede">Daily diesel and machine records for every site, from the tank to the office desk.</p>
            <div className="lp-actions">
              <Link href="/sign-in" className="lp-cta">Sign in to your site <span aria-hidden="true">→</span></Link>
              <a href="#next" className="lp-ghost">See what is coming</a>
            </div>
          </div>

          <div className="lp-panel" role="img" aria-label="Example of a site's daily summary: 900 litres used, 2,500 litres left, 12 of 14 machines working">
            <div className="lp-panel__bar"><i /><i /><i /><span>site summary · example</span></div>
            <dl className="lp-tiles">
              <div><dt>Used today</dt><dd>900 <small>L</small></dd></div>
              <div><dt>Left in tank</dt><dd className="lp-teal">2,500 <small>L</small></dd></div>
              <div><dt>Machines working</dt><dd>12 <small>/ 14</small></dd></div>
              <div><dt>Papers due soon</dt><dd className="lp-amber">3</dd></div>
            </dl>
            <figure className="lp-chart">
              <figcaption>Diesel used, last 7 days (litres)</figcaption>
              <svg viewBox="0 0 300 96" preserveAspectRatio="none" aria-hidden="true">
                <path className="lp-chart__area" d={`${line} L300 96 L0 96 Z`} />
                <path className="lp-chart__line" d={line} />
              </svg>
            </figure>
          </div>
        </section>

        <section id="today" className="lp-section wrap" data-reveal>
          <h2>What it does today</h2>
          <p className="lp-lede">One record per site, every day, built for entry on a phone.</p>
          <ul className="lp-grid">
            {today.map((f) => (
              <li key={f.name}><h3>{f.name}</h3><p>{f.text}</p></li>
            ))}
          </ul>
        </section>

        <section id="next" className="lp-band" data-reveal>
          <div className="wrap">
            <h2>Coming next: GPS and IoT tracking</h2>
            <p className="lp-lede">These are planned and not part of the app yet. They need trackers and sensors fitted on site.</p>
            <div className="lp-split">
              <figure className="lp-map">
                <svg viewBox="0 0 640 420" role="img" aria-label="Illustration of vehicles on a site map with a site boundary">
                  <path className="lp-map__fence" d="M70 70 L370 34 L590 90 L548 340 L130 362 Z" />
                  <path className="lp-map__route" d="M110 290 C200 170 300 190 340 200 S470 190 540 130" />
                  <path className="lp-map__route lp-map__route--b" d="M150 110 C250 220 330 290 420 300 S500 280 520 250" />
                  {([["Tipper", 540, 130], ["Excavator", 150, 110], ["Loader", 340, 200], ["Bowser", 420, 300]] as const).map(([name, cx, cy]) => (
                    <g key={name}>
                      <circle className="lp-map__halo" cx={cx} cy={cy} r="18" />
                      <circle className="lp-map__dot" cx={cx} cy={cy} r="8" />
                      <text x={cx} y={cy - 26} textAnchor="middle">{name}</text>
                    </g>
                  ))}
                </svg>
                <figcaption>Illustration of the planned site map</figcaption>
              </figure>
              <ul className="lp-planned">
                {planned.map((p) => (
                  <li key={p.name}>
                    <span className={p.tag === "GPS" ? "lp-tag" : "lp-tag lp-tag--iot"}>{p.tag} · Planned</span>
                    <h3>{p.name}</h3>
                    <p>{p.text}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section id="day" className="lp-section wrap" data-reveal>
          <h2>One day, one clear record</h2>
          <ol className="lp-grid">
            {steps.map((s) => (
              <li key={s.when}><h3>{s.when}</h3><p>{s.text}</p></li>
            ))}
          </ol>
        </section>

        <section className="lp-section wrap lp-split" data-reveal>
          <div>
            <h2>The balance is worked out</h2>
            <p className="lp-lede">Move the sliders and see what is left in the tank before a report is saved.</p>
          </div>
          <TankDemo />
        </section>
      </main>

      <footer className="lp-foot wrap">
        <p><strong>M.S.R. Projects &amp; Minerals (P) Ltd</strong></p>
        <p>Accounts are created by your administrator. Sign in with your registered mobile number.</p>
      </footer>
    </div>
  );
}
