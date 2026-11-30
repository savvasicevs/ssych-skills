#!/usr/bin/env node
// Checks ssych parts against the live registry before you install them.
//
//   node parts.mjs candlestick order-book     check these slugs: exists, free or paid, npm deps
//   node parts.mjs --all                      every part with its status
//   node parts.mjs --md                       the full catalog as markdown (references/catalog.md)
//
// A part is paid when its public registry item is a locked placeholder.
// Exit code 1 when any named slug does not exist or is paid.

const BASE = "https://ui.ssych.com/r";

// Parts this skill does not list. They still install, but --all and --md leave them out.
const UNLISTED = new Set([
  "swap-ticket",
  "cross-chain-swap",
  "crypto-fiat",
  "top-coins",
  "wallet-drawer",
  "wallet-home",
  "account-dropdown",
  "stablecoin-landing",
]);

// Catalog lines written for stock, FX and banking screens. They replace the registry description in --md.
const DESCRIBE = {
  "assets-balance-card": "A portfolio balance card with rolling odometer digits and an intraday chart you can drag taller, for brokerage and banking apps.",
  "balance-chart": "An account balance chart for brokerage and banking apps: an area line coloured by trend, with high and low marks and timeframes from 1H to All.",
  candlestick: "A candlestick chart with a volume histogram, a magnet crosshair and a live OHLC legend, for stock, FX and futures trading terminals.",
  "depth-chart": "A market depth chart for stock and FX exchanges showing bid and ask liquidity around the mid price, with a readout of size on each side.",
  "donut-chart": "A portfolio donut chart that shows allocation as a ring with the total in the centre, the ring and its legend highlighting together.",
  "dotted-area-chart": "A price area chart on a dotted field. Scrub it to light the stretch you have passed and read the price and move at any point.",
  "flow-bars": "A net flow bar chart for daily ETF, fund or account inflows and outflows, where dragging across days sums the run.",
  "series-spotlight": "A multi line chart of twelve assets with one highlighted at a time, for comparing stocks or currencies without losing the one you track.",
  "simple-chart": "A compact price card with one line and one number that follows your pointer, for broker apps, exchanges and market widgets.",
  "total-balance": "A total balance chart for brokerage and bank accounts with windows from 24h to All, reading balance, change and drawdown at any point.",
  "volume-profile": "A volume profile chart of traded volume by price with the point of control and value area, for stock, FX and futures traders.",
  amount: "Currency and share amount formatters that keep symbols, decimals, abbreviations and signed colours consistent across a fintech screen.",
  "balance-header": "An account balance header with the total, the 24h move and a privacy toggle that masks every figure, for brokerage, banking and fintech apps.",
  "order-book": "An exchange order book with bids, asks and depth bars, reading the cumulative size and value up to any price level, for stock, FX and futures front ends.",
  "tape-flow": "An order flow chart of the last 48 trades as bars sized by volume and coloured by side, for stock, FX and futures trading terminals.",
  "ticker-tape": "A scrolling ticker tape of stocks and currency pairs, green up and red down, paused on hover, for headers and trading dashboards.",
  "trade-journal-table": "A trade journal table for stock, FX and futures traders, with the open position lit and every closed trade settled to a win or loss.",
  "amount-slider": "An amount slider for choosing a share of a balance with 25, 50, 75 and 100 percent presets, for trade, withdraw and transfer forms.",
  "avatar-stack": "An overlapping avatar stack for teams, signers or shareholders that lifts and names one on hover and lists the overflow.",
  "order-ticket": "A buy and sell order form for limit and market orders where price, amount and total stay in sync, for stock exchanges and broker apps.",
  "approval-quorum": "A multi signer approval widget for treasury and payment releases, where risk, treasury and compliance sign off until the quorum is met.",
  "leverage-ticket": "A margin order ticket for FX, CFD and futures trading with long or short and a leverage slider that updates position size, fees and the liquidation price.",
  "market-shelf": "A row of market tiles with price, daily change and a 7 day sparkline, for broker and portfolio home screens.",
  "ascii-turntable": "A 3D logo mark drawn in ASCII characters that turns with the cursor, for fintech, AI and developer tool landing pages.",
  "news-card": "A market news card that cycles headlines with their source and time, for trading dashboards, broker apps and market portals.",
  "market-watchlist": "A watchlist that reads as one chart: every watched asset as a line from the same open, a row per asset, and the whole market beside it in sectors and yields, where any row adds itself to the list.",
};

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) return null;
  return res.json();
}

async function item(slug) {
  const d = await getJson(`${BASE}/${slug}.json`);
  if (!d) return { slug, exists: false };
  return {
    slug,
    exists: true,
    paid: Boolean(d.locked),
    type: d.type,
    title: (d.title || slug).replace(/ \(locked\)$/, ""),
    deps: d.dependencies || [],
    needs: (d.registryDependencies || []).map((u) => u.split("/").pop().replace(/\.json$/, "")),
  };
}

async function pool(list, n, fn) {
  const out = new Array(list.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (i < list.length) {
        const k = i++;
        out[k] = await fn(list[k]);
      }
    }),
  );
  return out;
}

async function index() {
  const reg = await getJson(`${BASE}/registry.json`);
  if (!reg) throw new Error(`Could not read ${BASE}/registry.json`);
  const seen = new Map();
  for (const it of reg.items) if (!seen.has(it.name) && !UNLISTED.has(it.name)) seen.set(it.name, it);
  return [...seen.values()];
}

const args = process.argv.slice(2);

if (args.includes("--md")) {
  const items = await index();
  const status = await pool(items.map((i) => i.name), 8, item);
  const byName = new Map(status.map((s) => [s.slug, s]));
  const groups = new Map();
  for (const it of items) {
    const s = byName.get(it.name);
    const key = s.paid ? "Paid screens and pages" : it.categories?.[0] || "other";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ ...it, ...s });
  }
  const order = ["charts", "data", "controls", "flows", "cards", "layout", "showcase", "effects", "dashboard", "landing-page", "Paid screens and pages"];
  const rank = (k) => (order.includes(k) ? order.indexOf(k) : 50);
  const keys = [...groups.keys()].sort((a, b) => rank(a) - rank(b));
  const free = status.filter((s) => !s.paid).length;
  const lines = [
    "# ssych parts catalog",
    "",
    `Generated from ${BASE}/registry.json on ${new Date().toISOString().slice(0, 10)}: ${status.length} parts, ${free} free (MIT), ${status.length - free} paid.`,
    "Regenerate with `node scripts/parts.mjs --md > references/catalog.md`. The live registry wins over this file; check slugs with `node scripts/parts.mjs <slug>` before installing.",
    "",
    "Free parts install with `npx shadcn@latest add @ssych/<slug>`. Paid parts need a signed in ssych.com account that owns them (see SKILL.md).",
    "",
  ];
  for (const k of keys) {
    lines.push(`## ${k}`, "");
    for (const p of groups.get(k).sort((a, b) => a.name.localeCompare(b.name))) {
      const desc = (DESCRIBE[p.name] || p.description || "").replace(/\s+/g, " ").trim();
      lines.push(`- \`${p.name}\`${p.paid ? " (paid)" : ""}: ${desc}`);
    }
    lines.push("");
  }
  process.stdout.write(lines.join("\n"));
} else if (args.includes("--all")) {
  const items = await index();
  const status = await pool(items.map((i) => i.name), 8, item);
  for (const s of status) console.log(`${s.paid ? "paid" : "free"}  ${s.slug}`);
} else if (args.length) {
  const status = await pool(args, 8, item);
  let bad = 0;
  for (const s of status) {
    if (!s.exists) {
      bad++;
      console.log(`missing  ${s.slug}  (no such part; do not install it, pick another from references/catalog.md)`);
    } else if (s.paid) {
      bad++;
      console.log(`paid     ${s.slug}  ${s.title}: needs an ssych.com account that owns it, see https://ssych.com/library/${s.slug}`);
    } else {
      const extra = [s.deps.length ? `npm: ${s.deps.join(" ")}` : "", s.needs.length ? `pulls in: ${s.needs.join(" ")}` : ""].filter(Boolean).join("; ");
      console.log(`free     ${s.slug}  ${s.title}${extra ? `  (${extra})` : ""}`);
    }
  }
  const ok = status.filter((s) => s.exists && !s.paid).map((s) => `@ssych/${s.slug}`);
  if (ok.length) console.log(`\ninstall: npx shadcn@latest add ${ok.join(" ")} --yes`);
  process.exit(bad ? 1 : 0);
} else {
  console.log("usage: node parts.mjs <slug> [slug...] | --all | --md");
}
