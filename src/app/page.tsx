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
      <header className="bar wrap">
        <Link href="/" className="brand">
          <Image src="/images/msr-logo.png" alt="" width={40} height={40} priority />
          <span>M.S.R. Projects & Minerals</span>
        </Link>
        <nav aria-label="Page">
          <a href="#records">What it records</a>
          <a href="#day">A day on site</a>
        </nav>
        <Link href="/sign-in" className="button button--small">
          Sign in
        </Link>
      </header>

      <main id="main">
        <section className="hero wrap">
          <h1>
            <span className="mask">
              <span>Every litre,</span>
            </span>
            <span className="mask">
              <span>accounted for.</span>
            </span>
          </h1>
          <div className="hero__foot">
            <p>Daily diesel and machine records for every M.S.R project site.</p>
            <Link href="/sign-in" className="button">
              Sign in to your site
            </Link>
          </div>
        </section>

        <figure className="scene">
          <Image
            src="/images/quarry.jpg"
            alt="A granite hill being quarried on the Deccan Plateau, with fields below"
            width={1920}
            height={874}
            sizes="100vw"
            priority
          />
        </figure>

        <section id="records" className="section wrap" data-reveal>
          <h2>What it records</h2>
          <dl className="records">
            {records.map((r) => (
              <div key={r.name}>
                <dt>{r.name}</dt>
                <dd>{r.text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="section wrap split" data-reveal>
          <div>
            <h2>The tank, worked out</h2>
            <p className="lead">Move the figures and see what is left, before anything is saved.</p>
          </div>
          <TankDemo />
        </section>

        <section id="day" className="day" data-reveal>
          <div className="wrap split">
            <div>
              <h2>A day on site</h2>
              <p className="lead">Built for a phone held next to the tank. Three short visits to one screen.</p>
              <Image
                src="/images/dump-truck.jpg"
                alt="A green dump truck parked at a quarry"
                width={1400}
                height={930}
                sizes="(min-width: 900px) 45vw, 100vw"
              />
            </div>
            <div className="slip">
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
          <Image
            src="/images/granite.jpg"
            alt="Close view of dark granite with silver flecks"
            width={1200}
            height={1200}
            sizes="(min-width: 900px) 40vw, 100vw"
          />
          <div>
            <h2>What it tells you</h2>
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
