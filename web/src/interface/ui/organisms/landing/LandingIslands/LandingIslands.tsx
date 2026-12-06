'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import s from '../Landing/Landing.module.css';

export type FrontierPoint = { weights: number[]; expectedReturn: number; volatility: number; symbol?: string };
export type FrontierModelData = { symbols: string[]; frontier: FrontierPoint[]; peers: FrontierPoint[] };

const ENHANCED = s.enhanced ?? '';
const VISIBLE = s.visible ?? '';
const CHANGING = s.changing ?? '';
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function LandingHeader() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      setScrolled(scrollY > 25);
      const active = !reducedMotion() && innerWidth > 700;
      document.querySelectorAll<HTMLElement>('[data-depth]').forEach((layer) => {
        const parent = layer.parentElement;
        if (!active || parent === null) {
          layer.style.transform = '';
          return;
        }
        const rect = parent.getBoundingClientRect();
        const shift = Math.max(-95, Math.min(95, (innerHeight / 2 - (rect.top + rect.height / 2)) * Number(layer.dataset.depth)));
        layer.style.transform = `translate3d(0,${shift.toFixed(2)}px,0)`;
      });
    };
    const request = () => {
      if (frame === 0) frame = requestAnimationFrame(update);
    };
    addEventListener('scroll', request, { passive: true });
    addEventListener('resize', request, { passive: true });
    update();
    let observer: IntersectionObserver | null = null;
    if (!reducedMotion() && 'IntersectionObserver' in window) {
      document.documentElement.classList.add(ENHANCED);
      const io = new IntersectionObserver(
        (entries) =>
          entries.forEach((e) => {
            if (e.isIntersecting) {
              e.target.classList.add(VISIBLE);
              io.unobserve(e.target);
            }
          }),
        { threshold: 0.12 },
      );
      document.querySelectorAll('[data-reveal]').forEach((el) => io.observe(el));
      observer = io;
    }
    return () => {
      removeEventListener('scroll', request);
      removeEventListener('resize', request);
      cancelAnimationFrame(frame);
      observer?.disconnect();
      document.documentElement.classList.remove(ENHANCED);
    };
  }, []);
  return (
    <header className={`${s.header} ${scrolled ? s.scrolled : ''}`}>
      <a className={s.wordmark} href="#top" aria-label="Starr home">
        Starr
      </a>
      <nav className={s.nav} aria-label="Main navigation">
        <a className={s.navLink} href="#perspective">
          Why Starr
        </a>
        <a className={s.navLink} href="#frontier">
          Explore
        </a>
        <a className={s.navLink} href="#participate">
          Participate
        </a>
        <a className={s.button} href="/app">
          Open app
        </a>
      </nav>
    </header>
  );
}

const pct = (value: number) => (value * 100).toFixed(2);
const L = 34;
const R = 18;
const T = 24;
const B = 40;

export function FrontierModel({ data }: { data: FrontierModelData }) {
  const [sel, setSel] = useState<{ kind: 'mix' | 'peer'; index: number }>({ kind: 'mix', index: 23 });
  const [size, setSize] = useState({ w: 820, h: 320 });
  const svgRef = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const svg = svgRef.current;
    if (svg === null) return;
    const measure = () => setSize({ w: Math.max(270, svg.clientWidth), h: svg.clientHeight || 320 });
    const ro = new ResizeObserver(measure);
    ro.observe(svg);
    return () => ro.disconnect();
  }, []);
  const { w, h } = size;
  const x = (v: number) => L + ((v * 100 - 5) / 27) * (w - L - R);
  const y = (v: number) => h - B - ((v * 100 - 2) / 15) * (h - T - B);
  const point = sel.kind === 'mix' ? data.frontier[sel.index] : data.peers[sel.index];
  if (point === undefined) return null;
  const curve = data.frontier.map((p) => `${x(p.volatility)},${y(p.expectedReturn)}`).join(' ');
  const pickCurve = (e: MouseEvent<SVGPolylineElement>) => {
    const r = e.currentTarget.ownerSVGElement?.getBoundingClientRect();
    if (r === undefined) return;
    const px = ((e.clientX - r.left) * w) / r.width;
    const py = ((e.clientY - r.top) * h) / r.height;
    let nearest = 0;
    let best = Infinity;
    data.frontier.forEach((p, i) => {
      const d = Math.hypot(px - x(p.volatility), py - y(p.expectedReturn));
      if (d < best) {
        best = d;
        nearest = i;
      }
    });
    setSel({ kind: 'mix', index: nearest });
  };
  const peerKey = (i: number) => (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setSel({ kind: 'peer', index: i });
    }
  };
  return (
    <>
      <svg ref={svgRef} className={s.modelChart} viewBox={`0 0 ${w} ${h}`} role="group" aria-label="Efficient frontier: modeled expected return versus volatility. Use the range control or select a basket point.">
        <title>Calculated efficient frontier using synthetic assumptions</title>
        <desc>Fifty optimized long-only mixes and five individual baskets. Horizontal axis is modeled annual volatility; vertical axis is expected annual return. Use the range control to inspect every mix.</desc>
        {[4, 10, 16].map((t) => (
          <g key={`y${t}`}>
            <line x1={L} x2={w - R} y1={y(t / 100)} y2={y(t / 100)} stroke="rgba(181,226,236,.12)" />
            <text x={L - 8} y={y(t / 100) + 3} textAnchor="end">
              {t}%
            </text>
          </g>
        ))}
        {[5, 15, 25, 30].map((t) => (
          <text key={`x${t}`} x={x(t / 100)} y={h - B + 20} textAnchor="middle">
            {t}%
          </text>
        ))}
        <text x={L} y={11}>
          Expected return
        </text>
        <text x={w - R} y={h - 2} textAnchor="end">
          Volatility →
        </text>
        <polyline points={curve} fill="none" stroke="var(--ice)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
        <polyline className={s.curveHit} points={curve} fill="none" stroke="transparent" strokeWidth={24} onClick={pickCurve} />
        {data.peers.map((p, i) => {
          const on = sel.kind === 'peer' && sel.index === i;
          const dx = p.symbol === 'MOONSHOT' ? -10 : 9;
          return (
            <g key={p.symbol} data-peer={i} tabIndex={0} role="button" aria-pressed={on} aria-label={`Select ${p.symbol}: ${pct(p.expectedReturn)} percent expected return, ${pct(p.volatility)} percent volatility`} onClick={() => setSel({ kind: 'peer', index: i })} onKeyDown={peerKey(i)}>
              <circle cx={x(p.volatility)} cy={y(p.expectedReturn)} r={15} fill="transparent" />
              <circle className={s.peerDot} cx={x(p.volatility)} cy={y(p.expectedReturn)} r={on ? 5 : 3} fill={on ? 'var(--copper)' : '#718e96'} />
              <text className={s.peerLabel} x={x(p.volatility) + dx} y={y(p.expectedReturn) - 9} textAnchor={dx < 0 ? 'end' : 'start'}>
                {p.symbol}
              </text>
            </g>
          );
        })}
        {sel.kind === 'mix' && (
          <g pointerEvents="none">
            <circle cx={x(point.volatility)} cy={y(point.expectedReturn)} r={10} fill="rgba(181,226,236,.1)" stroke="rgba(181,226,236,.4)" />
            <circle cx={x(point.volatility)} cy={y(point.expectedReturn)} r={4} fill="var(--ice)" />
          </g>
        )}
      </svg>
      <div className={s.modelControl}>
        <label htmlFor="mixRange">Explore the mixes</label>
        <input
          id="mixRange"
          className={s.range}
          type="range"
          min={0}
          max={data.frontier.length - 1}
          step={1}
          value={sel.kind === 'mix' ? sel.index : 23}
          onChange={(e) => setSel({ kind: 'mix', index: Number(e.target.value) })}
          aria-label="Choose an optimized basket mix"
          aria-valuetext={sel.kind === 'mix' ? `Mix ${sel.index + 1} of ${data.frontier.length}, expected return ${pct(point.expectedReturn)} percent, volatility ${pct(point.volatility)} percent` : undefined}
        />
      </div>
      <div className={s.modelResults} aria-live="polite" aria-atomic="true">
        <div className={s.modelHeading}>
          <h3>{sel.kind === 'mix' ? 'Modeled mix' : `${point.symbol} alone`}</h3>
          <span>{sel.kind === 'mix' ? `${sel.index + 1} / ${data.frontier.length}` : 'Single-basket reference'}</span>
        </div>
        <div className={s.modelMetrics}>
          <div>
            <div className={s.metricLabel}>Expected annual return</div>
            <div className={s.metricValue}>
              {pct(point.expectedReturn)}
              <span>%</span>
            </div>
          </div>
          <div>
            <div className={s.metricLabel}>Modeled volatility</div>
            <div className={s.metricValue}>
              {pct(point.volatility)}
              <span>%</span>
            </div>
          </div>
        </div>
        <div className={s.weights} aria-label="Selected allocation">
          {data.symbols.map((symbol, i) => (
            <div key={symbol} className={s.weight}>
              <div className={s.weightLabel}>{symbol}</div>
              <div className={s.weightNumber}>{((point.weights[i] ?? 0) * 100).toFixed(1)}%</div>
              <div className={s.weightTrack} aria-hidden="true">
                <i style={{ width: `${(point.weights[i] ?? 0) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
        <div className={s.modelBottom}>
          <details className={s.details}>
            <summary>What am I looking at?</summary>
            <p>Each point is a long-only mix, optimized for the lowest modeled volatility at a chosen expected return. Weights add to 100%; no borrowing or short positions.</p>
            <p>These are synthetic assumptions, not market forecasts or promised yields. Fees and trading costs are excluded. The curve is a set of calculated allocations; the architecture is just architecture.</p>
          </details>
          <a className={s.textLink} href="/app">
            Explore in the app
          </a>
        </div>
      </div>
    </>
  );
}

const ACCOUNT = {
  holdings: {
    rows: [
      ['Basket holdings', '4,081.52'],
      ['Available cash', '4,080.00'],
      ['Liquidity principal', '2,000.00'],
      ['Unclaimed fees', '12.80'],
    ],
    note: 'Account value includes each asset once. The example holds two TECH and two MEGA shares.',
  },
  earnings: {
    rows: [
      ['Basket price result', '+161.52'],
      ['Earned LP swap fees', '+12.80'],
      ['LP rent / fee-seat income', '0.00'],
      ['Realized basket result', '0.00'],
    ],
    note: 'Price results and earned income stay separate. Prior illustrative fees are counted once, not added again when claimed.',
  },
} as const;
type AccountKey = keyof typeof ACCOUNT;

export function AccountTabs() {
  const [tab, setTab] = useState<AccountKey>('holdings');
  const refs = useRef<Record<AccountKey, HTMLButtonElement | null>>({ holdings: null, earnings: null });
  const onKey = (e: KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const next: AccountKey = e.key === 'Home' ? 'holdings' : e.key === 'End' ? 'earnings' : tab === 'holdings' ? 'earnings' : 'holdings';
    setTab(next);
    refs.current[next]?.focus();
  };
  return (
    <>
      <div className={s.accountTabs} role="tablist" aria-label="Example account details">
        {(['holdings', 'earnings'] as const).map((key) => (
          <button
            key={key}
            ref={(el) => {
              refs.current[key] = el;
            }}
            id={`${key}Tab`}
            type="button"
            role="tab"
            aria-selected={tab === key}
            aria-controls="accountPanel"
            tabIndex={tab === key ? 0 : -1}
            onClick={() => setTab(key)}
            onKeyDown={onKey}
          >
            {key === 'holdings' ? 'Holdings' : 'Earnings'}
          </button>
        ))}
      </div>
      <div id="accountPanel" role="tabpanel" tabIndex={0} aria-labelledby={`${tab}Tab`}>
        {ACCOUNT[tab].rows.map(([label, value]) => (
          <div key={label} className={s.accountRow}>
            <span>{label}</span>
            <b>{value}</b>
          </div>
        ))}
      </div>
      <div className={s.accountNote}>{ACCOUNT[tab].note}</div>
    </>
  );
}

const ROLES = {
  trader: { label: 'Trader', aria: 'trader', number: '01 / Trader', title: 'Turn a view into a position.', text: 'Choose a basket, enter an amount, then review the quote before trading. Track your position and its result in Portfolio.', links: [['Explore markets', '/app']] },
  lp: { label: 'Liquidity provider', aria: 'liquidity provider', number: '02 / Liquidity provider', title: 'Keep the market moving.', text: 'Choose a pool, set an amount, then review the deposit before adding liquidity. LPs receive swap fees without an active seat, or rent while in range during a seat term. Income is never guaranteed.', links: [['Explore liquidity', '/app/earn']] },
  curator: {
    label: 'Curator',
    aria: 'curator',
    number: '03 / Curator',
    title: 'Shape what comes next.',
    text: 'Choose assets and fixed units, review the composition, then save a draft. Launch and initial liquidity are separate steps. Fee auctions are another job: a settled holder receives swap fees and pays rent, without changing the basket’s assets or fee policy.',
    links: [
      ['Create a basket', '/app/curate'],
      ['Explore fee auctions', '/app/curate?view=auctions'],
    ],
  },
} as const;
type Role = keyof typeof ROLES;
const ROLE_KEYS = ['trader', 'lp', 'curator'] as const;

export function RoleOrbits() {
  const [role, setRole] = useState<Role>('trader');
  const story = useRef<HTMLDivElement>(null);
  const choose = (key: Role) => {
    setRole(key);
    const el = story.current;
    if (el === null || reducedMotion()) return;
    el.classList.remove(CHANGING);
    void el.offsetWidth;
    el.classList.add(CHANGING);
  };
  const r = ROLES[role];
  return (
    <>
      <div className={s.orbitViewport}>
        <div className={s.orbitWorld} data-depth=".08" role="group" aria-label="Ways to participate">
          <img className={s.orbitArt} src="/art/orbital-commons.png" alt="" aria-hidden="true" loading="lazy" decoding="async" />
          {ROLE_KEYS.map((key) => (
            <button key={key} type="button" className={`${s.planet} ${s[key]}`} aria-pressed={role === key} aria-label={`Explore the ${ROLES[key].aria} role`} onClick={() => choose(key)}>
              <span className={s.planetLabel}>{ROLES[key].label}</span>
            </button>
          ))}
        </div>
      </div>
      <div className={s.roleChoices} role="group" aria-label="Ways to participate">
        {ROLE_KEYS.map((key) => (
          <button key={key} type="button" aria-pressed={role === key} onClick={() => choose(key)}>
            {ROLES[key].label}
          </button>
        ))}
      </div>
      <div className={s.wrap}>
        <div ref={story} className={s.roleStory} aria-live="polite" aria-atomic="true">
          <div>
            <div className={s.roleNumber}>{r.number}</div>
            <h3>{r.title}</h3>
          </div>
          <div className={s.roleCopy}>
            <p>{r.text}</p>
            <div className={s.roleLinks}>
              {r.links.map(([label, href]) => (
                <a key={label} className={s.textLink} href={href}>
                  {label}
                </a>
              ))}
            </div>
          </div>
        </div>
        <p className={s.roleInvitation}>Choose a planet to see its part in the market. Everyone can use Portfolio.</p>
      </div>
    </>
  );
}
