import s from '../Landing/Landing.module.css';
import { AccountTabs, FrontierModel, RoleOrbits, type FrontierModelData } from '../LandingIslands/LandingIslands';

const GRADES = [
  ['A', '<12%', '0.01%'],
  ['B', '12% to <20%', '0.0127%'],
  ['C', '20% to <30%', '0.031%'],
  ['D', '≥30%', '0.1004%'],
] as const;

export function RiskProblem() {
  return (
    <section className={s.problem} id="perspective">
      <div className={`${s.wrap} ${s.problemGrid}`} data-reveal>
        <div>
          <div className={s.eyebrow}>A market should read the room.</div>
          <h2>
            Risk moves.
            <br />
            Fixed fees don’t.
          </h2>
          <div className={s.problemCopy}>
            <p>Starr makes a basket’s volatility readable through a grade. That grade informs the swap fee, so the cost of trading has a visible basis.</p>
          </div>
        </div>
        <div className={s.gradePanel}>
          <h3>One grade. One trading fee.</h3>
          <table className={s.gradeTable}>
            <caption className={s.srOnly}>Base risk grades, annualized volatility bands and calibrated swap fees.</caption>
            <thead>
              <tr>
                <th scope="col">Base grade</th>
                <th scope="col">Annualized volatility</th>
                <th scope="col">Swap fee</th>
              </tr>
            </thead>
            <tbody>
              {GRADES.map(([grade, band, fee]) => (
                <tr key={grade}>
                  <th scope="row">
                    <span className={s.gradeLetter} data-grade={grade}>
                      {grade}
                    </span>
                  </th>
                  <td>{band}</td>
                  <td>{fee}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className={s.gradeNote}>Base-grade examples · calibrated, not final. Short histories can change the applied grade.</p>
          <p className={s.feeRecipient}>
            <strong>No active seat:</strong> swap fees go to LPs.
            <br />
            <strong>Active settled seat:</strong> the holder receives swap fees and pays rent to in-range LPs.
          </p>
        </div>
      </div>
    </section>
  );
}

export function FrontierSection({ data }: { data: FrontierModelData }) {
  return (
    <section className={s.frontier} id="frontier" aria-labelledby="frontier-title">
      <img className={s.frontierArt} src="/art/frontier-observatory.png" alt="" data-depth=".1" aria-hidden="true" loading="lazy" decoding="async" />
      <div className={s.wrap}>
        <div className={s.splitHeader} data-reveal>
          <div>
            <div className={s.eyebrow}>Perspective before position.</div>
            <h2 className={s.sectionTitle} id="frontier-title">
              See the trade-off.
              <br />
              Before the trade.
            </h2>
          </div>
          <p>Move along the efficient frontier to explore different mixes of baskets. Every point has an allocation behind it.</p>
        </div>
        <div className={s.model} data-reveal>
          <div className={s.modelLabel}>
            <b>Efficient frontier</b>
            <span>Illustrative model · {data.frontier.length} optimized mixes</span>
          </div>
          <FrontierModel data={data} />
        </div>
      </div>
    </section>
  );
}

export function PortfolioExcerpt() {
  return (
    <section className={s.portfolio} id="portfolio" aria-labelledby="portfolio-title">
      <div className={`${s.wrap} ${s.twoCol}`}>
        <div className={s.portfolioCopy} data-reveal>
          <div className={s.eyebrow}>The whole picture. Finally.</div>
          <h2 className={s.sectionTitle} id="portfolio-title">
            What you own.
            <br />
            What it earns.
          </h2>
          <p>See the assets behind your baskets and keep your account in perspective. Holdings, price changes and earned income belong together, without being confused.</p>
          <a className={s.textLink} href="/app/portfolio">
            See your Portfolio
          </a>
        </div>
        <div className={s.accountDemo} data-reveal aria-label="Illustrative portfolio account">
          <div className={s.accountTopline}>
            <span>Portfolio / Account value</span>
            <span>Funded example</span>
          </div>
          <div className={s.accountValue}>
            10,174.32<small>USDG</small>
          </div>
          <div className={s.accountChange}>+174.32 on 10,000 contributed capital</div>
          <AccountTabs />
        </div>
      </div>
    </section>
  );
}

export function ActorOrbits() {
  return (
    <section className={s.orbits} id="participate" aria-labelledby="orbits-title">
      <div className={`${s.wrap} ${s.splitHeader}`} data-reveal>
        <div>
          <div className={s.eyebrow}>Find your orbit.</div>
          <h2 className={s.sectionTitle} id="orbits-title">
            Different roles.
            <br />
            One market.
          </h2>
        </div>
        <p>Trade a view, put liquidity to work, or create something worth holding. You don’t have to choose just one.</p>
      </div>
      <RoleOrbits />
    </section>
  );
}

const QUESTIONS = [
  ['What am I actually buying?', 'A basket share represents fixed quantities of its underlying asset tokens. You can inspect the holdings before trading. Your buy or sell quote also accounts for fees, available liquidity and price impact.'],
  ['How do risk-based fees work?', 'Starr turns observations about the basket’s assets into a volatility grade. The applied grade informs its swap fee and fee-seat rent floor. It does not set the share price or guarantee a return.'],
  ['Does the frontier predict performance?', 'No. This example uses synthetic assumptions to illustrate how basket mixes change modeled return and volatility. Each selectable mix is mathematically optimized, but the assumptions are not a forecast, and trading costs are excluded.'],
  ['Who receives the trading fees?', 'Without an active fee seat, grade swap fees go to liquidity providers. During an active seat, the holder receives those fees and pays rent to in-range liquidity providers. Neither income stream is guaranteed. A bid is only a bid until a seat is settled.'],
  ['Does a curator control the basket?', 'Creating a basket defines its fixed composition; funding its market is a separate step. Bidding for temporary fee rights is another job entirely. A fee-seat holder cannot change the basket’s assets or its fee policy.'],
  ['What can I try right now?', 'Connect a wallet to the configured local fork to trade baskets, mint or redeem, provide liquidity, create baskets and bid for fee rights. When a fork is unavailable, the app explicitly labels its demo data and simulations. The research prototype is unaudited.'],
] as const;

export function LandingQuestions() {
  return (
    <section className={s.questions} id="questions" aria-labelledby="questions-title">
      <div className={`${s.wrap} ${s.questionsGrid}`}>
        <div data-reveal>
          <div className={s.eyebrow}>Good questions.</div>
          <h2 id="questions-title">
            A little clarity.
            <br />A lot less mystery.
          </h2>
        </div>
        <div className={s.faq} data-reveal>
          {QUESTIONS.map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function LandingClosing() {
  return (
    <div className={s.wrap}>
      <section className={s.closing} data-reveal>
        <h2>Explore the frontier</h2>
        <a className={s.button} href="/app">
          Open app
        </a>
      </section>
      <footer className={s.footer}>
        <a className={s.wordmark} href="#top">
          Starr
        </a>
        <p>Risk, in perspective. Fees, by design.</p>
        <a href="/app/protocol">Explore the protocol</a>
      </footer>
    </div>
  );
}
