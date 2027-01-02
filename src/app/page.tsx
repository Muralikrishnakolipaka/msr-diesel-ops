import { Instrument_Sans, Plus_Jakarta_Sans, Spline_Sans_Mono } from "next/font/google";
import Image from "next/image";
import Link from "next/link";
import { Capabilities } from "@/components/landing/capabilities";
import { Reveal } from "@/components/landing/reveal";
import { TankDemo } from "@/components/landing/tank-demo";
import { COMPANY_NAME, COMPANY_SUBTITLE } from "@/features/settings/domain/branding";
import "./landing.css";

/* Downloaded at build time and served by the app itself, which the content security policy requires. */
const display = Plus_Jakarta_Sans({ variable: "--lp-display", subsets: ["latin"] });
const body = Instrument_Sans({ variable: "--lp-body", subsets: ["latin"] });
const label = Spline_Sans_Mono({ variable: "--lp-label", subsets: ["latin"] });

const planned = [
  { tag: "GPS", name: "Where each machine is", text: "Position and route of vehicles, with an alert when one leaves its site." },
  { tag: "GPS", name: "Distance and running hours", text: "Filled from the tracker, to compare with what was written down." },
  { tag: "IoT", name: "Tank level sensor", text: "The site tank read directly, next to the calculated balance." },
  { tag: "IoT", name: "Flow meter at the pump", text: "Litres recorded as they are dispensed, against each machine." },
  { tag: "IoT", name: "Sudden drop alerts", text: "A warning when fuel falls while nothing is being issued." },
];

const steps = [
  { moment: "Shift start", when: "Morning", text: "Open today's report. The opening stock is already there." },
  { moment: "Operations", when: "Through the day", text: "Add deliveries, each vehicle's litres and any breakdown." },
  { moment: "Verification", when: "Evening", text: "Check what is left against the dip, submit, and the office verifies it." },
];

const vehicles = [["Tipper", 790, 105], ["Excavator", 220, 95], ["Loader", 510, 175], ["Bowser", 610, 260]] as const;

/* Illustrative week, not company data. */
const week = [620, 760, 690, 910, 840, 1020, 900];
const x = (i: number) => (i / (week.length - 1)) * 240;
const y = (v: number) => 40 - ((v - 500) / 600) * 36;
const line = week.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");

export default function Home() {
  return (
    <div className={`lp ${display.variable} ${body.variable} ${label.variable}`}>
      <Reveal />
      <header className="lp-top">
        <div className="wrap">
          <Link href="/" className="brand">
            <Image src="/images/msr-logo.png" alt="" width={36} height={36} priority />
            <span><strong>{COMPANY_NAME}</strong><small>{COMPANY_SUBTITLE}</small></span>
          </Link>
          <Link href="/sign-in" className="lp-pill lp-pill--small">Sign in <span aria-hidden="true">→</span></Link>
        </div>
      </header>

      <main id="main">
        <section className="lp-hero">
          <Image className="lp-hero__photo" src="/images/hero-night.jpg" alt="" fill priority sizes="100vw" />
          <div className="wrap">
            <div className="lp-hero__copy">
              <p className="lp-kicker lp-kicker--dot">Diesel and fleet records · GPS and IoT coming</p>
              <h1>Precise diesel control. <span>Every litre seen.</span></h1>
              <p className="lp-lede">Daily diesel and machine records for every site, from the tank to the office desk.</p>
              <div className="lp-actions">
                <Link href="/sign-in" className="lp-pill">Sign in to your site <span aria-hidden="true">→</span></Link>
                <a href="#next" className="lp-link">See what is coming <span aria-hidden="true">↓</span></a>
              </div>
            </div>

            <div className="lp-strip" role="img" aria-label="Example of a site's daily summary: 900 litres used, 2,500 litres left, 12 of 14 machines working, 3 papers due soon">
              <p className="lp-strip__title">Example figures</p>
              <dl>
                <div><dt>Used today</dt><dd>900 <small>L</small></dd></div>
                <div><dt>Left in tank</dt><dd className="lp-lime">2,500 <small>L</small></dd></div>
                <div><dt>Machines working</dt><dd>12 <small>/ 14</small></dd></div>
                <div><dt>Papers due soon</dt><dd className="lp-amber">3</dd></div>
                <div className="lp-spark">
                  <dt>7-day use (L)</dt>
                  <dd>
                    <svg viewBox="0 0 240 44" preserveAspectRatio="none" aria-hidden="true">
                      <path className="lp-spark__area" d={`${line} L240 44 L0 44 Z`} />
                      <path className="lp-spark__line" d={line} />
                    </svg>
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </section>

        <section id="today" className="lp-section">
          <div className="wrap" data-reveal>
            <Capabilities />
          </div>
        </section>

        <section id="next" className="lp-section lp-section--glow">
          <div className="wrap" data-reveal>
            <div className="lp-head">
              <div>
                <p className="lp-kicker">Hardware roadmap</p>
                <h2>Coming next: GPS and IoT tracking</h2>
              </div>
              <p className="lp-lede">These are planned and not part of the app yet. They need trackers and sensors fitted on site.</p>
            </div>
            <figure className="lp-map">
              <svg viewBox="0 0 960 360" role="img" aria-label="Illustration of vehicles on a site map with a site boundary">
                <path className="lp-map__fence" d="M90 60 L540 28 L880 78 L810 300 L190 320 Z" />
                <path className="lp-map__route" d="M160 250 C290 140 430 160 510 175 S700 160 790 105" />
                <path className="lp-map__route lp-map__route--b" d="M220 95 C360 190 470 250 610 260 S730 240 760 215" />
                {vehicles.map(([name, cx, cy], i) => (
                  <g key={name} className={i < 2 ? undefined : "lp-map__alt"}>
                    <circle className="lp-map__halo" cx={cx} cy={cy} r="20" />
                    <circle className="lp-map__dot" cx={cx} cy={cy} r="6" />
                    <text x={cx} y={cy - 29} textAnchor="middle">{name}</text>
                  </g>
                ))}
              </svg>
              <figcaption>Illustration of the planned site map</figcaption>
            </figure>
            <ul className="lp-rail">
              {planned.map((p) => (
                <li key={p.name}>
                  <span className={p.tag === "GPS" ? "lp-kicker" : "lp-kicker lp-kicker--blue"}>{p.tag} · Planned</span>
                  <h3>{p.name}</h3>
                  <p>{p.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="day" className="lp-section">
          <div className="wrap" data-reveal>
            <p className="lp-kicker lp-kicker--blue">Daily workflow</p>
            <h2>One day, one clear record</h2>
            <ol className="lp-steps">
              {steps.map((s) => (
                <li key={s.when}>
                  <span className="lp-kicker">{s.moment}</span>
                  <h3>{s.when}</h3>
                  <p>{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="calculator" className="lp-section">
          <div className="wrap" data-reveal>
            <TankDemo>
              <p className="lp-kicker">Live calculation</p>
              <h2>The balance is worked out</h2>
              <p className="lp-lede">Move the sliders and see what is left in the tank before a report is saved.</p>
            </TankDemo>
          </div>
        </section>
      </main>

      <footer className="lp-foot wrap">
        <p><strong>M.S.R. Projects &amp; Minerals (P) Ltd</strong></p>
        <p>Accounts are created by your administrator. Sign in with your registered mobile number.</p>
        <p>Hero picture generated with Google Stitch.</p>
      </footer>

      <nav className="lp-dock" aria-label="Page sections">
        <a href="#today">Features</a>
        <a href="#next">GPS &amp; IoT</a>
        <a href="#day" className="lp-dock__wide">Workflow</a>
        <a href="#calculator" className="lp-dock__main">Tank calc</a>
      </nav>
    </div>
  );
}
