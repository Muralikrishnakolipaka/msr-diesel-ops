import Image from "next/image";
import Link from "next/link";
import { Reveal } from "@/components/landing/reveal";
import { TankDemo } from "@/components/landing/tank-demo";

const records = [
  { name: "Diesel in", text: "Every delivery, with the price per litre when you have it." },
  { name: "Diesel out", text: "Litres to each vehicle and machine, with meter readings, trips and tonnes." },
  { name: "Left in tank", text: "Worked out from yesterday. Nobody types an opening figure." },
  { name: "Breakdowns", text: "Which machine stopped, at which site, and how often." },
  { name: "Papers due", text: "Insurance, fitness, tax, permit and pollution dates before they lapse." },
];

const day = [
  {
    when: "Morning",
    rows: [
      ["Open today's report", "opening is filled"],
      ["Note a delivery", "litres in"],
    ],
  },
  {
    when: "Through the day",
    rows: [
      ["Add each vehicle", "litres out"],
      ["Mark a breakdown", "if any"],
    ],
  },
  {
    when: "Evening",
    rows: [
      ["Check what is left", "against the dip"],
      ["Save", "office sees it"],
    ],
  },
];

const insights = [
  { title: "When the tank runs dry", text: "An expected run-out date for each site, and the day to order by." },
  { title: "Which machine drinks more", text: "Litres per hour or per kilometre, flagged when a vehicle drifts above its own usual." },
  { title: "What next month needs", text: "A range for the coming 7 and 30 days, from each site's own history." },
];

export default function Home() {
  return (
    <>
      <Reveal />
      <header className="bar bar--landing wrap">
        <Link href="/" className="brand">
          <Image src="/images/msr-logo.png" alt="" width={40} height={40} priority />
          <span><strong>M.S.R. Projects &amp; Minerals</strong><small>Diesel operations</small></span>
        </Link>
        <nav aria-label="Page">
          <a href="#records">What it handles</a>
          <a href="#day">How it works</a>
        </nav>
        <Link href="/sign-in" className="button button--quiet button--small">Sign in</Link>
      </header>

      <main id="main">
        <section className="hero wrap">
          <div className="hero__copy">
            <p className="eyebrow"><i aria-hidden="true" /> M.S.R. DIESEL OPERATIONS</p>
            <h1>Every litre,<br /><span>accounted for.</span></h1>
            <p className="hero__lede">Daily diesel and machine records, clear from the site tank to the office desk.</p>
            <div className="hero__actions">
              <Link href="/sign-in" className="button">Sign in to your site <span aria-hidden="true">→</span></Link>
              <a href="#records" className="hero__secondary">See what it handles <span aria-hidden="true">↓</span></a>
            </div>
            <div className="hero__proof">
              <span><i aria-hidden="true">✓</i> One report per site, every day</span>
              <span><i aria-hidden="true">✓</i> Built for phone-first entry</span>
            </div>
          </div>
          <div className="hero-preview" aria-label="Illustrative daily diesel summary">
            <div className="hero-preview__top">
              <div className="hero-preview__brand"><span className="hero-preview__mark"><Image src="/images/msr-logo.png" alt="" width={28} height={28} /></span><span><strong>Daily report</strong><small>Project site · Today</small></span></div>
              <span className="hero-preview__tag">ILLUSTRATIVE</span>
            </div>
            <div className="hero-preview__heading"><span>Fuel at a glance</span><span className="hero-preview__dot" aria-hidden="true" /></div>
            <div className="hero-preview__metrics">
              <div><span>Opening stock</span><strong>2,400 <small>L</small></strong><i className="hero-preview__line hero-preview__line--blue" /></div>
              <div><span>Diesel in</span><strong>1,000 <small>L</small></strong><i className="hero-preview__line hero-preview__line--blue" /></div>
              <div><span>Used today</span><strong>900 <small>L</small></strong><i className="hero-preview__line hero-preview__line--green" /></div>
              <div className="hero-preview__key"><span>Left in tank</span><strong>2,500 <small>L</small></strong><small>Calculated from the daily report</small></div>
            </div>
            <div className="hero-preview__bottom"><span><i aria-hidden="true" /> Report ready for office check</span><span>Illustrative data</span></div>
          </div>
        </section>

        <section id="records" className="section wrap" data-reveal>
          <div className="section__intro"><p className="eyebrow">A CLEAR DAILY PICTURE</p><h2>From the tank<br />to the full fleet.</h2><p className="lead">Keep the details that matter together, with a record behind every number.</p></div>
          <dl className="records">
            {records.map((r, index) => (
              <div key={r.name}>
                <dt><span className="records__index">{String(index + 1).padStart(2, "0")}</span>{r.name}</dt>
                <dd>{r.text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="section wrap split" data-reveal>
          <div>
            <p className="eyebrow">A LIVE CALCULATION</p>
            <h2>The balance<br />is worked out.</h2>
            <p className="lead">Change the example figures and see the closing balance before a report is saved.</p>
          </div>
          <TankDemo />
        </section>

        <section id="day" className="day" data-reveal>
          <div className="wrap split">
            <div>
              <p className="eyebrow">A SIMPLE ROUTINE</p>
              <h2>One day.<br />One clear record.</h2>
              <p className="lead">Built for a supervisor on site and an office team checking the figures.</p>
              <Image
                src="/images/dump-truck.jpg"
                alt="A green dump truck parked at a quarry"
                width={1400}
                height={930}
                sizes="(min-width: 900px) 45vw, 100vw"
              />
            </div>
            <div className="slip">
              <div className="slip__top"><span>DAILY REPORT</span><span className="slip__status"><i aria-hidden="true" /> WORKFLOW</span></div>
              {day.map((part) => (
                <div key={part.when}>
                  <h3>{part.when}</h3>
                  <ul>
                    {part.rows.map(([task, note]) => (
                      <li key={task}>
                        <span>{task}</span>
                        <i aria-hidden="true" />
                        <span>{note}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <p className="slip__total">One report per site, every day</p>
            </div>
          </div>
        </section>

        <section className="section wrap split split--picture" data-reveal>
          <div className="insights-photo"><Image src="/images/granite.jpg" alt="Close view of dark granite with silver flecks" width={1200} height={1200} sizes="(min-width: 900px) 40vw, 100vw" /><span>M.S.R. PROJECTS &amp; MINERALS</span></div>
          <div>
            <p className="eyebrow">A BETTER VIEW OF THE WORK</p>
            <h2>Know where<br />to look next.</h2>
            {insights.map((i) => (
              <div key={i.title} className="insight">
                <h3>{i.title}</h3>
                <p>{i.text}</p>
              </div>
            ))}
            <p className="small">Estimates appear once a site has a few weeks of reports.</p>
          </div>
        </section>

        <Link href="/sign-in" className="band">
          <span className="wrap">
            <span>Use the mobile number your administrator registered.</span>
            <strong>Sign in</strong>
          </span>
        </Link>
      </main>

      <footer className="footer wrap">
        <p className="footer__name">M.S.R. Projects &amp; Minerals (P) Ltd</p>
        <p>Diesel Operations. Accounts are created by your administrator.</p>
        <p className="small">
          Pictures:{" "}
          <a href="https://commons.wikimedia.org/wiki/Special:Redirect/page/204986355">Granite quarry, Deccan Plateau</a> by
          Rohitjahnavi (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>),{" "}
          <a href="https://commons.wikimedia.org/w/index.php?curid=16388656">Aveling Barford dump truck</a> by morebyless (
          <a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>),{" "}
          <a href="https://commons.wikimedia.org/w/index.php?curid=84543693">Silver Galaxy Granite</a> by James St. John (
          <a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>). Via Wikimedia Commons, resized.
        </p>
      </footer>
    </>
  );
}
