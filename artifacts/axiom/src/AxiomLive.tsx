import { useState, useEffect, useRef, useCallback } from "react";

const UNIVERSE: Record<string, { name: string; sector: string; color: string }> = {
AAPL: { name: "Apple",        sector: "Consumer Tech",  color: "#a8d8ff" },
NVDA: { name: "NVIDIA",       sector: "Semiconductors", color: "#76ff7a" },
MSFT: { name: "Microsoft",    sector: "Cloud / AI",     color: "#ffb347" },
GOOGL:{ name: "Alphabet",     sector: "AI / Ads",       color: "#ff6b6b" },
META: { name: "Meta",         sector: "Social / AI",    color: "#c084fc" },
TSLA: { name: "Tesla",        sector: "EV / Energy",    color: "#f87171" },
AMZN: { name: "Amazon",       sector: "Cloud / E-Com",  color: "#fbbf24" },
AMD:  { name: "AMD",          sector: "Semiconductors", color: "#34d399" },
AVGO: { name: "Broadcom",     sector: "Semiconductors", color: "#60a5fa" },
PLTR: { name: "Palantir",     sector: "AI / Defense",   color: "#e879f9" },
NFLX: { name: "Netflix",      sector: "Streaming",      color: "#ff4444" },
CRM:  { name: "Salesforce",   sector: "Cloud SaaS",     color: "#00b4ff" },
ORCL: { name: "Oracle",       sector: "Cloud / DB",     color: "#ff6633" },
TSM:  { name: "TSMC",         sector: "Semiconductors", color: "#f0c040" },
QCOM: { name: "Qualcomm",     sector: "Wireless / AI",  color: "#55aaff" },
INTC: { name: "Intel",        sector: "Semiconductors", color: "#0099ff" },
COIN: { name: "Coinbase",     sector: "Crypto",         color: "#0052ff" },
PANW: { name: "Palo Alto",    sector: "Cybersecurity",  color: "#00cfcf" },
CRWD: { name: "CrowdStrike",  sector: "Cybersecurity",  color: "#ff2244" },
MU:   { name: "Micron",       sector: "Memory / AI",    color: "#cc0000" },
ADBE: { name: "Adobe",        sector: "Creative AI",    color: "#ff5555" },
NOW:  { name: "ServiceNow",   sector: "Enterprise AI",  color: "#62d84e" },
SNOW: { name: "Snowflake",    sector: "Data Cloud",     color: "#29b5e8" },
NET:  { name: "Cloudflare",   sector: "Network Sec",    color: "#f6821f" },
MSTR: { name: "MicroStrategy",sector: "Bitcoin Proxy",  color: "#ff8800" },
};

const TICKERS = Object.keys(UNIVERSE);
const INITIAL_CASH = 100000;
const MODEL = "claude-sonnet-4-6";

// ── Data fetchers ──────────────────────────────────────────────────────

async function fetchYahooQuote(ticker: string) {
try {
const url = "/api/yahoo/quote/" + ticker;
const r = await fetch(url);
if (!r.ok) return null;
const d = await r.json();
const meta = d && d.chart && d.chart.result && d.chart.result[0] && d.chart.result[0].meta;
if (!meta) return null;
const c  = meta.regularMarketPrice || meta.previousClose;
const pc = meta.chartPreviousClose || meta.previousClose || c;
const h  = meta.regularMarketDayHigh || c;
const l  = meta.regularMarketDayLow  || c;
const dp = pc ? +((c - pc) / pc * 100).toFixed(3) : 0;
return { c: +c.toFixed(2), pc: +pc.toFixed(2), h: +h.toFixed(2), l: +l.toFixed(2), dp, d: +(c - pc).toFixed(2) };
} catch (_e) {
return null;
}
}

async function fetchYahooHistory(ticker: string, range: string, interval: string) {
try {
const url = "/api/yahoo/history/" + ticker + "?range=" + range + "&interval=" + interval;
const r = await fetch(url);
if (!r.ok) return null;
const d = await r.json();
const res = d && d.chart && d.chart.result && d.chart.result[0];
if (!res) return null;
const timestamps: number[] = res.timestamps || res.timestamp || [];
const q = (res.indicators && res.indicators.quote && res.indicators.quote[0]) || {};
const closes: number[] = q.close || [];
const highs: number[]  = q.high  || [];
const lows: number[]   = q.low   || [];
const vols: number[]   = q.volume|| [];
return timestamps
.map(function(t, i) { return { t: t * 1000, o: (q.open || [])[i], c: closes[i], h: highs[i], l: lows[i], v: vols[i] }; })
.filter(function(b) { return b.c != null; });
} catch (_e) {
return null;
}
}

async function fetchYahooNews(ticker: string) {
try {
const url = "/api/yahoo/news/" + ticker;
const r = await fetch(url);
if (!r.ok) return [];
const d = await r.json();
const news = (d && d.news) || [];
return news.map(function(n: any, i: number) {
return {
id: "yn-" + ticker + "-" + i,
headline: n.title || "",
source: n.publisher || "Yahoo Finance",
url: n.link || "",
time: (n.providerPublishTime || 0) * 1000,
tickers: n.relatedTickers || [ticker],
};
});
} catch (_e) {
return [];
}
}

async function callClaude(system: string, user: string, maxTok?: number) {
const r = await fetch("/api/claude", {
method: "POST",
headers: { "Content-Type": "application/json" },
body: JSON.stringify({ model: MODEL, system, user, maxTok: maxTok || 900 }),
});
const d = await r.json();
if (d.error) throw new Error(d.error);
return d.text || "";
}

function parseJSON(text: string) {
try { return JSON.parse(text.trim()); } catch (_e) {}
const m = text.match(/{[\s\S]*}/);
if (m) { try { return JSON.parse(m[0]); } catch (_e) {} }
return null;
}

// ── Math helpers ───────────────────────────────────────────────────────

function calcEMA(arr: number[], n: number) {
const k = 2 / (n + 1);
const out: number[] = [];
arr.forEach(function(v, i) {
out.push(i === 0 ? v : +(v * k + out[i - 1] * (1 - k)).toFixed(4));
});
return out;
}

function calcRSI(arr: number[], n?: number) {
n = n || 14;
return arr.map(function(_, i) {
if (i < n!) return 50;
let g = 0, l = 0;
for (let j = i - n! + 1; j <= i; j++) {
const dd = arr[j] - arr[j - 1];
if (dd > 0) g += dd; else l -= dd;
}
return +(100 - 100 / (1 + g / (l || 0.001))).toFixed(1);
});
}

function calcMACD(arr: number[]) {
const e12 = calcEMA(arr, 12);
const e26 = calcEMA(arr, 26);
const line = e12.map(function(v, i) { return +(v - e26[i]).toFixed(4); });
const sig  = calcEMA(line, 9);
return { line: line, sig: sig, hist: line.map(function(v, i) { return +(v - sig[i]).toFixed(4); }) };
}

function calcBB(arr: number[], n?: number) {
n = n || 20;
return arr.map(function(_, i) {
if (i < n! - 1) return null;
const s = arr.slice(i - n! + 1, i + 1);
const m = s.reduce(function(x, v) { return x + v; }, 0) / n!;
const sd = Math.sqrt(s.reduce(function(x, v) { return x + Math.pow(v - m, 2); }, 0) / n!);
return { upper: +(m + 2 * sd).toFixed(2), mid: +m.toFixed(2), lower: +(m - 2 * sd).toFixed(2) };
});
}

function calcEquity(port: any, q: any) {
return port.cash + Object.entries(port.positions).reduce(function(s: number, entry: any) {
const t = entry[0], p = entry[1];
return s + ((q[t] && q[t].c) || p.avgCost) * p.shares;
}, 0);
}

// ── Globe component ────────────────────────────────────────────────────

function Globe() {
const ref = useRef<HTMLCanvasElement>(null);
useEffect(function() {
const cv = ref.current;
if (!cv) return;
const ctx = cv.getContext("2d")!;
const W = cv.width, H = cv.height;
const CX = W / 2, CY = H / 2, R = Math.min(W, H) * 0.38;
let angle = 0;
let frame: number;
const N = 100;
const dots: { phi: number; theta: number; size: number }[] = [];
for (let i = 0; i < N; i++) {
dots.push({
phi:   Math.acos(2 * Math.random() - 1),
theta: Math.random() * Math.PI * 2,
size:  Math.random() * 1.5 + 0.4,
});
}
const conns: [number, number][] = [];
for (let i = 0; i < N; i++) {
for (let j = i + 1; j < N; j++) {
const a = dots[i], b = dots[j];
const dx = Math.sin(a.phi) * Math.cos(a.theta) - Math.sin(b.phi) * Math.cos(b.theta);
const dy = Math.sin(a.phi) * Math.sin(a.theta) - Math.sin(b.phi) * Math.sin(b.theta);
const dz = Math.cos(a.phi) - Math.cos(b.phi);
if (dx * dx + dy * dy + dz * dz < 0.18) conns.push([i, j]);
}
}

function project(phi: number, theta: number) {
  const x = Math.sin(phi) * Math.cos(theta + angle);
  const y = Math.cos(phi);
  const z = Math.sin(phi) * Math.sin(theta + angle);
  return { sx: CX + x * R, sy: CY - y * R, z: z, vis: z > -0.05 };
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  const grd = ctx.createRadialGradient(CX, CY, R * 0.4, CX, CY, R * 1.3);
  grd.addColorStop(0, "rgba(0,255,136,0.05)");
  grd.addColorStop(1, "rgba(0,255,136,0)");
  ctx.beginPath(); ctx.arc(CX, CY, R * 1.3, 0, Math.PI * 2); ctx.fillStyle = grd; ctx.fill();
  ctx.beginPath(); ctx.arc(CX, CY, R, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(0,255,136,0.10)"; ctx.lineWidth = 1; ctx.stroke();
  [-60, -30, 0, 30, 60].forEach(function(lat) {
    const phi = ((90 - lat) * Math.PI) / 180;
    const ry = Math.sin(phi) * R, yy = CY - Math.cos(phi) * R;
    ctx.beginPath(); ctx.ellipse(CX, yy, ry, ry * 0.14, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(0,255,136,0.05)"; ctx.lineWidth = 0.5; ctx.stroke();
  });
  const pr = dots.map(function(d) { return project(d.phi, d.theta); });
  conns.forEach(function(conn) {
    const a = pr[conn[0]], b = pr[conn[1]];
    if (!a.vis || !b.vis) return;
    const alpha = (Math.min(a.z, b.z) * 0.3 + 0.05).toFixed(2);
    ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy);
    ctx.strokeStyle = "rgba(0,255,136," + alpha + ")"; ctx.lineWidth = 0.5; ctx.stroke();
  });
  dots.forEach(function(d, i) {
    const p = pr[i]; if (!p.vis) return;
    const alpha = (p.z * 0.65 + 0.25).toFixed(2);
    ctx.beginPath(); ctx.arc(p.sx, p.sy, d.size * (p.z * 0.4 + 0.6), 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0,255,136," + alpha + ")"; ctx.fill();
  });
  angle += 0.003;
  frame = requestAnimationFrame(draw);
}

draw();
return function() { cancelAnimationFrame(frame); };
}, []);
return <canvas ref={ref} width={380} height={380} style={{ display: "block" }} />;
}

// ── Boot screen ────────────────────────────────────────────────────────

const BOOT_LINES = [
{ t: 80,   text: "AXIOM AUTONOMOUS TRADING SYSTEM v6.0",           color: "#00ff88", size: 13 },
{ t: 240,  text: "CLASSIFIED // EYES ONLY // TOP SECRET",           color: "#ff3355", size: 9  },
{ t: 380,  text: "—————————————––",    color: "#0e2040", size: 9  },
{ t: 500,  text: "[SYS] Initializing neural core…",               color: "#7a9cc8", size: 9  },
{ t: 640,  text: "[SYS] Calibrating adaptive trade engine…",      color: "#7a9cc8", size: 9  },
{ t: 780,  text: "[OK]  Yahoo Finance Quotes  >>>>>>>>>> ONLINE",   color: "#34d399", size: 9  },
{ t: 900,  text: "[OK]  Yahoo Finance History >>>>>>>>>> ONLINE",   color: "#34d399", size: 9  },
{ t: 1020, text: "[OK]  Yahoo Finance News   >>>>>>>>>> ONLINE",    color: "#34d399", size: 9  },
{ t: 1140, text: "[OK]  Claude AI Engine     >>>>>>     ONLINE",    color: "#fbbf24", size: 9  },
{ t: 1280, text: "—————————————––",    color: "#0e2040", size: 9  },
{ t: 1400, text: "[CHART] Interactive 1D / 1W / 1Y / ALL TIME",     color: "#60a5fa", size: 9  },
{ t: 1520, text: "[CHART] Hover crosshair + OHLC tooltip",          color: "#60a5fa", size: 9  },
{ t: 1640, text: "[NEWS]  Per-ticker live headlines + source",       color: "#fb923c", size: 9  },
{ t: 1780, text: "[RISK]  MAX 35% | MIN CASH 10% | STOP+TARGET",    color: "#fbbf24", size: 9  },
{ t: 1920, text: "—————————————––",    color: "#0e2040", size: 9  },
{ t: 2050, text: "PORTFOLIO: $100,000  |  WATCHLIST: 25 TICKERS",   color: "#60a5fa", size: 11 },
{ t: 2280, text: "ALL SYSTEMS NOMINAL. READY FOR DEPLOYMENT.",      color: "#00ff88", size: 11 },
{ t: 2550, text: ">>>  AXIOM  v6  ONLINE",                          color: "#00ff88", size: 18 },
];

function BootScreen(props: { onComplete: () => void }) {
const onComplete = props.onComplete;
const [visible, setVisible] = useState<number[]>([]);
const [scanX, setScanX]     = useState(0);
const [done, setDone]       = useState(false);
const [fadeOut, setFadeOut] = useState(false);
const bottomRef = useRef<HTMLDivElement>(null);

useEffect(function() {
const timers = BOOT_LINES.map(function(ln, i) {
return setTimeout(function() { setVisible(function(v) { return v.concat([i]); }); }, ln.t);
});
const scanT = setInterval(function() { setScanX(function(x) { return (x + 3) % 110; }); }, 16);
const doneT = setTimeout(function() { setDone(true); clearInterval(scanT); }, 3000);
return function() { timers.forEach(clearTimeout); clearInterval(scanT); clearTimeout(doneT); };
}, []);

useEffect(function() {
if (bottomRef.current) bottomRef.current.scrollIntoView({ behavior: "smooth" });
}, [visible]);

function handleDeploy() {
setFadeOut(true);
setTimeout(onComplete, 700);
}

return (
<div style={{
position: "fixed", inset: 0, background: "#000",
display: "flex", alignItems: "center", justifyContent: "center",
zIndex: 9999, opacity: fadeOut ? 0 : 1, transition: "opacity 0.7s",
fontFamily: "'JetBrains Mono','Courier New',monospace",
}}>
<div style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 1,
background: "repeating-linear-gradient(0deg,transparent,transparent 2px,rgba(0,255,136,0.015) 2px,rgba(0,255,136,0.015) 4px)" }} />
<div style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 2,
background: "radial-gradient(ellipse at center,transparent 25%,rgba(0,0,0,0.92) 100%)" }} />
<div style={{ position: "absolute", left: "8%", top: "50%", transform: "translateY(-50%)", zIndex: 3, opacity: 0.85 }}>
<Globe />
</div>
<div style={{ position: "relative", zIndex: 4, width: "min(480px,44vw)", maxHeight: "82vh",
overflowY: "auto", scrollbarWidth: "none", padding: "0 10px", marginLeft: "8vw" }}>
<div style={{ textAlign: "center", marginBottom: 18 }}>
<div style={{ fontSize: 42, color: "#00ff88", lineHeight: 1,
textShadow: "0 0 30px #00ff88, 0 0 60px #00ff8860",
animation: "hexPulse 2s ease-in-out infinite" }}>
O
</div>
</div>
{BOOT_LINES.map(function(ln, i) {
return (
<div key={i} style={{
height: visible.indexOf(i) >= 0 ? "auto" : 0,
overflow: "hidden",
opacity: visible.indexOf(i) >= 0 ? 1 : 0,
transition: "opacity 0.12s",
marginBottom: ln.size > 10 ? 6 : 2,
}}>
<div style={{
fontSize: ln.size, color: ln.color,
letterSpacing: ln.size > 12 ? "6px" : "1.5px",
fontWeight: ln.size > 12 ? 900 : 400,
textShadow: ln.color === "#00ff88" ? "0 0 12px " + ln.color + "80" : "none",
}}>
{ln.text}
</div>
</div>
);
})}
{!done && visible.length > 4 && (
<div style={{ margin: "8px 0", height: 2, background: "#0a1a10", borderRadius: 1, overflow: "hidden" }}>
<div style={{ height: "100%", width: "20%",
background: "linear-gradient(90deg,transparent,#00ff88,transparent)",
transform: "translateX(" + (scanX * 4) + "%)",
transition: "transform 0.016s linear",
}} />
</div>
)}
{done && (
<div style={{ textAlign: "center", marginTop: 22 }}>
<button onClick={handleDeploy} style={{
background: "transparent", border: "2px solid #00ff88", color: "#00ff88",
fontFamily: "'JetBrains Mono',monospace", fontSize: 11, letterSpacing: "6px",
fontWeight: 900, padding: "12px 40px", cursor: "pointer",
textShadow: "0 0 12px #00ff88", boxShadow: "0 0 20px #00ff8840",
animation: "btnPulse 1.5s ease-in-out infinite",
}}>
DEPLOY AXIOM
</button>
</div>
)}
<div ref={bottomRef} />
</div>
<style>{`@keyframes hexPulse { 0%, 100% { text-shadow: 0 0 30px #00ff88, 0 0 60px #00ff8860; } 50% { text-shadow: 0 0 50px #00ff88, 0 0 100px #00ff8880; } } @keyframes btnPulse { 0%, 100% { box-shadow: 0 0 20px #00ff8840; } 50% { box-shadow: 0 0 40px #00ff8870; } }`}</style>
</div>
);
}

// ── EMA helper ─────────────────────────────────────────────────────────

function computeEma(prices: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const result: number[] = new Array(prices.length).fill(0);
  let seed = 0, count = 0;
  for (let i = 0; i < Math.min(period, prices.length); i++) { seed += prices[i]; count++; }
  let prev = seed / count;
  for (let i = 0; i < prices.length; i++) {
    if (i < period - 1) { result[i] = prices[i]; }
    else if (i === period - 1) { result[i] = prev; }
    else { prev = prices[i] * k + prev * (1 - k); result[i] = prev; }
  }
  return result;
}

// ── Interactive chart canvas ───────────────────────────────────────────

function InteractiveChart(props: { bars: any[]; color?: string; height?: number; showEmas?: boolean }) {
const bars      = props.bars      || [];
const color     = props.color     || "#00ff88";
const height    = props.height    || 340;
const showEmas  = props.showEmas  !== false;
const ref       = useRef<HTMLCanvasElement>(null);
const [hov, setHov] = useState<number | null>(null);

useEffect(function() {
const cv = ref.current;
if (!cv || bars.length < 2) return;
const ctx = cv.getContext("2d")!;
const W = cv.offsetWidth || 900;
cv.width = W; cv.height = height;
ctx.clearRect(0, 0, W, height);

const pL = 72, pR = 8, pT = 14, pB = 36;
const volH = 52, gap = 6;
const priceH = height - pT - pB - volH - gap;
const cw = W - pL - pR;
const n = bars.length;

const closes = bars.map(function(b) { return b.c; });
const highs  = bars.map(function(b) { return b.h || b.c; });
const lows   = bars.map(function(b) { return b.l || b.c; });
const vols   = bars.map(function(b) { return b.v || 0; });

const mn  = Math.min.apply(null, lows)  * 0.9982;
const mx  = Math.max.apply(null, highs) * 1.0018;
const rng = mx - mn || 1;

function px(i: number): number { return pL + (i / Math.max(n - 1, 1)) * cw; }
function py(v: number): number { return pT + priceH - ((v - mn) / rng) * priceH; }

// background
ctx.fillStyle = "#020509";
ctx.fillRect(0, 0, W, height);

// horizontal gridlines (10 levels)
for (let gi = 0; gi <= 10; gi++) {
  const v = mn + (rng / 10) * gi;
  const y = py(v);
  ctx.strokeStyle = gi % 5 === 0 ? "#0e1e36" : "#08111f";
  ctx.lineWidth = 1; ctx.setLineDash([]);
  ctx.beginPath(); ctx.moveTo(pL, y); ctx.lineTo(W - pR, y); ctx.stroke();
  ctx.fillStyle = gi % 2 === 0 ? "#3a5a80" : "#2a4060";
  ctx.font = "8px 'JetBrains Mono',monospace"; ctx.textAlign = "right";
  ctx.fillText("$" + v.toFixed(2), pL - 4, y + 3);
}
ctx.setLineDash([]);

// vertical gridlines
const step = Math.max(1, Math.floor(n / 9));
bars.forEach(function(b, i) {
  if (i % step !== 0 && i !== n - 1) return;
  const x = px(i);
  ctx.strokeStyle = "#09121e"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x, pT); ctx.lineTo(x, pT + priceH); ctx.stroke();
});

// EMA overlays
if (showEmas && n >= 10) {
  const ema9  = computeEma(closes, 9);
  const ema21 = computeEma(closes, 21);
  const ema50 = computeEma(closes, 50);
  const emaData = [
    { data: ema9,  col: "#e879f9cc", lw: 1,   dash: [] as number[]    },
    { data: ema21, col: "#fbbf24cc", lw: 1,   dash: []                },
    { data: ema50, col: "#60a5facc", lw: 1.5, dash: [5, 3] as number[]},
  ];
  emaData.forEach(function(el) {
    if (el.data.length < 2) return;
    ctx.beginPath(); ctx.setLineDash(el.dash);
    el.data.forEach(function(v, i) {
      const y = py(v);
      if (i === 0) ctx.moveTo(px(i), y); else ctx.lineTo(px(i), y);
    });
    ctx.strokeStyle = el.col; ctx.lineWidth = el.lw; ctx.stroke();
    ctx.setLineDash([]);
  });
  // legend
  const legend = [["EMA9","#e879f9"], ["EMA21","#fbbf24"], ["EMA50","#60a5fa"]];
  legend.forEach(function(item, li) {
    const lx = pL + 8 + li * 70;
    ctx.fillStyle = item[1]; ctx.fillRect(lx, pT + 4, 18, 2);
    ctx.fillStyle = item[1]; ctx.font = "7px 'JetBrains Mono',monospace"; ctx.textAlign = "left";
    ctx.fillText(item[0], lx + 22, pT + 8);
  });
}

// price: candlesticks if < 300 bars, else area line
const useCandlesticks = n <= 300;
if (!useCandlesticks) {
  const grd = ctx.createLinearGradient(0, pT, 0, pT + priceH);
  grd.addColorStop(0, color + "30"); grd.addColorStop(1, color + "00");
  ctx.beginPath(); ctx.moveTo(px(0), pT + priceH);
  bars.forEach(function(b, i) { ctx.lineTo(px(i), py(b.c)); });
  ctx.lineTo(px(n - 1), pT + priceH); ctx.closePath();
  ctx.fillStyle = grd; ctx.fill();
  ctx.beginPath();
  bars.forEach(function(b, i) {
    if (i === 0) ctx.moveTo(px(0), py(b.c)); else ctx.lineTo(px(i), py(b.c));
  });
  ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.stroke();
} else {
  const bw = Math.max(1.5, Math.min(12, (cw / n) * 0.72));
  bars.forEach(function(b, i) {
    const x = px(i);
    const isUp = b.o != null ? b.c >= b.o : (i === 0 || b.c >= bars[i - 1].c);
    const bc   = isUp ? "#00c870" : "#ff3050";
    const oY   = py(b.o != null ? b.o : b.c);
    const cY   = py(b.c);
    const hY   = py(b.h || b.c);
    const lY   = py(b.l || b.c);
    // wick
    ctx.strokeStyle = bc + "cc"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, hY); ctx.lineTo(x, lY); ctx.stroke();
    // body
    const bTop = Math.min(oY, cY);
    const bH   = Math.max(1.5, Math.abs(cY - oY));
    ctx.fillStyle = bc;
    ctx.fillRect(x - bw / 2, bTop, bw, bH);
    // outline on up (hollow feel)
    if (isUp && bw >= 4) {
      ctx.strokeStyle = bc + "80"; ctx.lineWidth = 0.5;
      ctx.strokeRect(x - bw / 2, bTop, bw, bH);
    }
  });
}

// last price line
const lastP = bars[n - 1].c;
const lpY   = py(lastP);
ctx.strokeStyle = color + "55"; ctx.lineWidth = 1; ctx.setLineDash([3, 4]);
ctx.beginPath(); ctx.moveTo(pL, lpY); ctx.lineTo(W - pR, lpY); ctx.stroke();
ctx.setLineDash([]);
ctx.fillStyle = color + "cc"; ctx.font = "bold 8px 'JetBrains Mono',monospace"; ctx.textAlign = "left";
ctx.fillText("$" + lastP.toFixed(2), W - pR + 2, lpY + 3);

// volume histogram
const maxVol = Math.max.apply(null, vols) || 1;
const volY0  = pT + priceH + gap;
const volY1  = volY0 + volH;
ctx.strokeStyle = "#0a1526"; ctx.lineWidth = 1;
ctx.beginPath(); ctx.moveTo(pL, volY0); ctx.lineTo(W - pR, volY0); ctx.stroke();
ctx.fillStyle = "#2a4060"; ctx.font = "7px 'JetBrains Mono',monospace"; ctx.textAlign = "right";
ctx.fillText("VOL", pL - 4, volY0 + 10);

bars.forEach(function(b, i) {
  const x   = px(i);
  const bw2 = Math.max(1, Math.min(12, (cw / n) * 0.75));
  const vh  = ((b.v || 0) / maxVol) * volH;
  const isUp = b.o != null ? b.c >= b.o : (i === 0 || b.c >= bars[i - 1].c);
  ctx.fillStyle = isUp ? "#00c87044" : "#ff305044";
  ctx.fillRect(x - bw2 / 2, volY1 - vh, bw2, vh);
});
// vol labels
const volMid = maxVol / 2;
ctx.fillStyle = "#2a4060"; ctx.font = "7px 'JetBrains Mono',monospace"; ctx.textAlign = "right";
ctx.fillText((maxVol >= 1e6 ? (maxVol / 1e6).toFixed(1) + "M" : (maxVol / 1e3).toFixed(0) + "K"), pL - 4, volY1);
ctx.fillText((volMid >= 1e6 ? (volMid / 1e6).toFixed(1) + "M" : (volMid / 1e3).toFixed(0) + "K"), pL - 4, volY0 + volH / 2 + 3);

// x-axis labels
ctx.textAlign = "center";
bars.forEach(function(b, i) {
  if (i % step !== 0 && i !== n - 1) return;
  const dd  = new Date(b.t);
  const lbl = n <= 400
    ? dd.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false })
    : dd.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  ctx.fillStyle = "#2a4070"; ctx.font = "8px 'JetBrains Mono',monospace";
  ctx.fillText(lbl, px(i), height - pB + 14);
});

// crosshair + OHLC tooltip
if (hov !== null && bars[hov]) {
  const b  = bars[hov];
  const hx = px(hov);
  const hy = py(b.c);
  ctx.strokeStyle = "rgba(255,255,255,0.08)"; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
  ctx.beginPath(); ctx.moveTo(hx, pT); ctx.lineTo(hx, pT + priceH); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(pL, hy); ctx.lineTo(W - pR, hy); ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath(); ctx.arc(hx, hy, 4, 0, Math.PI * 2);
  ctx.fillStyle = color; ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.4)"; ctx.lineWidth = 1; ctx.stroke();

  const dd2  = new Date(b.t);
  const timeLbl = n <= 400
    ? dd2.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false })
    : dd2.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const isUp  = b.o != null ? b.c >= b.o : true;
  const pctS  = b.o != null ? " " + (b.c >= b.o ? "▲" : "▼") + " " + Math.abs((b.c - b.o) / b.o * 100).toFixed(2) + "%" : "";
  const volS  = (b.v || 0) >= 1e6 ? ((b.v || 0) / 1e6).toFixed(2) + "M" : ((b.v || 0) / 1e3).toFixed(0) + "K";
  const lines = [
    timeLbl,
    "O: $" + (b.o != null ? b.o.toFixed(2) : "—") + "  C: $" + b.c.toFixed(2) + pctS,
    "H: $" + (b.h || b.c).toFixed(2) + "  L: $" + (b.l || b.c).toFixed(2),
    "Volume: " + volS,
  ];
  ctx.font = "bold 10px 'JetBrains Mono',monospace";
  const tw = Math.max.apply(null, lines.map(function(l) { return ctx.measureText(l).width; }));
  let tx = hx + 14, ty = hy - 68;
  if (tx + tw + 22 > W) tx = hx - tw - 30;
  if (ty < pT + 4) ty = pT + 4;
  ctx.fillStyle = "rgba(2,8,18,0.97)"; ctx.strokeStyle = color + "70"; ctx.lineWidth = 1;
  const boxH = lines.length * 18 + 14;
  ctx.beginPath(); ctx.roundRect(tx - 6, ty - 4, tw + 22, boxH, 4); ctx.fill(); ctx.stroke();
  lines.forEach(function(l, li) {
    const lc = li === 0 ? "#60a5fa" : li === 1 ? (isUp ? "#00ff88" : "#ff3355") : "#aac4e8";
    ctx.fillStyle = lc; ctx.fillText(l, tx + 5, ty + 14 + li * 18);
  });

  // volume crosshair dot
  const vh = ((b.v || 0) / maxVol) * volH;
  ctx.beginPath(); ctx.arc(hx, volY1 - vh, 3, 0, Math.PI * 2);
  ctx.fillStyle = isUp ? "#00c870" : "#ff3050"; ctx.fill();
}

}, [bars, color, height, hov, showEmas]);

function onMouseMove(e: React.MouseEvent<HTMLCanvasElement>) {
const cv = ref.current;
if (!cv || bars.length < 2) return;
const rect = cv.getBoundingClientRect();
const mx = (e.clientX - rect.left) * (cv.width / rect.width);
const pL = 72, pR = 8, cw = cv.width - pL - pR;
const idx = Math.round(((mx - pL) / cw) * (bars.length - 1));
setHov(Math.max(0, Math.min(bars.length - 1, idx)));
}

return (
<div style={{ position: "relative", background: "#020509", borderRadius: 4 }}>
<canvas
ref={ref}
style={{ display: "block", width: "100%", cursor: "crosshair", height: height + "px" }}
onMouseMove={onMouseMove}
onMouseLeave={function() { setHov(null); }}
/>
{bars.length === 0 && (
<div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center",
justifyContent: "center", color: "#1e3a60", fontSize: "10px" }}>
Loading chart…
</div>
)}
</div>
);
}

// ── Mini sparkline ─────────────────────────────────────────────────────

function Spark(props: { prices: number[]; color?: string; w?: number; h?: number }) {
const prices = props.prices || [];
const color  = props.color  || "#00ff88";
const w = props.w || 110;
const h = props.h || 44;
const ref = useRef<HTMLCanvasElement>(null);
useEffect(function() {
const cv = ref.current;
if (!cv || prices.length < 2) return;
const ctx = cv.getContext("2d")!; ctx.clearRect(0, 0, w, h);
const mn = Math.min.apply(null, prices), mx = Math.max.apply(null, prices), rng = mx - mn || 1;
const pts = prices.map(function(p, i) { return { x: (i / (prices.length - 1)) * w, y: h - ((p - mn) / rng) * (h - 6) - 3 }; });
const grd = ctx.createLinearGradient(0, 0, 0, h);
grd.addColorStop(0, color + "44"); grd.addColorStop(1, color + "00");
ctx.beginPath(); ctx.moveTo(pts[0].x, h);
pts.forEach(function(p) { ctx.lineTo(p.x, p.y); });
ctx.lineTo(pts[pts.length - 1].x, h); ctx.closePath(); ctx.fillStyle = grd; ctx.fill();
ctx.beginPath();
pts.forEach(function(p, i) { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
ctx.strokeStyle = color; ctx.lineWidth = 1.8; ctx.stroke();
}, [prices, color, w, h]);
return <canvas ref={ref} width={w} height={h} style={{ display: "block" }} />;
}

// ── PnL curve ──────────────────────────────────────────────────────────

function PnlCurve(props: { history: { t: number; v: number }[] }) {
const history = props.history || [];
const ref = useRef<HTMLCanvasElement>(null);
useEffect(function() {
const cv = ref.current;
if (!cv || history.length < 2) return;
const ctx = cv.getContext("2d")!, W = cv.width, H = cv.height;
ctx.clearRect(0, 0, W, H);
const vals = history.map(function(p) { return p.v; });
const mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals), rng = mx - mn || 1;
const pts = vals.map(function(v, i) { return { x: (i / (vals.length - 1)) * W, y: H - ((v - mn) / rng) * (H - 6) - 3 }; });
const c = vals[vals.length - 1] >= INITIAL_CASH ? "#00ff88" : "#ff3355";
const grd = ctx.createLinearGradient(0, 0, 0, H);
grd.addColorStop(0, c + "30"); grd.addColorStop(1, c + "00");
ctx.beginPath(); ctx.moveTo(pts[0].x, H);
pts.forEach(function(p) { ctx.lineTo(p.x, p.y); });
ctx.lineTo(pts[pts.length - 1].x, H); ctx.closePath(); ctx.fillStyle = grd; ctx.fill();
ctx.beginPath();
pts.forEach(function(p, i) { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.stroke();
const base = H - ((INITIAL_CASH - mn) / rng) * (H - 6) - 3;
ctx.beginPath(); ctx.setLineDash([4, 4]);
ctx.moveTo(0, base); ctx.lineTo(W, base);
ctx.strokeStyle = "#1e3060"; ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);
}, [history]);
return <canvas ref={ref} width={500} height={70} style={{ display: "block", width: "100%" }} />;
}

// ── Constants ──────────────────────────────────────────────────────────

const ACT_C: Record<string, string> = { BUY: "#00ff88", SELL: "#ff3355", HOLD: "#fbbf24" };

const RANGES: Record<string, { range: string; interval: string }> = {
"1D":  { range: "1d",  interval: "5m"  },
"1W":  { range: "5d",  interval: "60m" },
"1Y":  { range: "1y",  interval: "1d"  },
"ALL": { range: "5y",  interval: "1wk" },
};

const TRADE_SYS = "You are AXIOM — aggressive trading AI, $100K portfolio. Max 35% per position, keep at least 10% cash, every trade needs stop_loss AND target. Return ONLY valid JSON with no markdown:\n{\"decisions\":[{\"ticker\":\"NVDA\",\"action\":\"BUY\",\"shares\":10,\"reason\":\"string\",\"confidence\":8,\"stop_loss\":820.00,\"target\":920.00}],\"commentary\":\"2 sentences\",\"heat\":65,\"regime\":\"BULL\"}\nActions: BUY, SELL, or HOLD. Make 3-6 decisions. Only use tickers from the market data provided.";

// ── Main app ───────────────────────────────────────────────────────────

export default function AxiomLive() {
const [booted,       setBooted]       = useState(false);
const [quotes,       setQuotes]       = useState<Record<string, any>>({});
const [indicators,   setIndicators]   = useState<Record<string, any>>({});
const [mktStatus,    setMktStatus]    = useState<string | null>(null);
const [running,      setRunning]      = useState(false);
const [commentary,   setCommentary]   = useState("Awaiting market data…");
const [regime,       setRegime]       = useState("-");
const [heat,         setHeat]         = useState(0);
const [decisions,    setDecisions]    = useState<any[]>([]);
const [portfolio,    setPortfolio]    = useState<any>(function() {
try {
  const saved = localStorage.getItem("axiom_portfolio");
  if (saved) return JSON.parse(saved);
} catch (_e) {}
return { cash: INITIAL_CASH, positions: {}, trades: [], pnlHistory: [{ t: Date.now(), v: INITIAL_CASH }] };
});
const [memory,       setMemory]       = useState<Record<string, any>>({});
const [tab,          setTab]          = useState("live");
const [focus,        setFocus]        = useState("NVDA");
const [chartRange,   setChartRange]   = useState("1D");
const [chartBars,    setChartBars]    = useState<Record<string, any>>({});
const [tickerNews,   setTickerNews]   = useState<Record<string, any[]>>({});
const [newsLoading,  setNewsLoading]  = useState<Record<string, boolean>>({});
const [aiTestInput,  setAiTestInput]  = useState("");
const [aiTestReply,  setAiTestReply]  = useState("");
const [aiTestBusy,   setAiTestBusy]   = useState(false);
const [aiTestTicker, setAiTestTicker] = useState("NVDA");
const [chartLoading, setChartLoading] = useState<Record<string, boolean>>({});
const [sysLog,       setSysLog]       = useState<any[]>([]);
const [lastQt,       setLastQt]       = useState<string | null>(null);
const [tradeCount,   setTradeCount]   = useState(0);
const [aiStatus,     setAiStatus]     = useState("idle");
const [qLoading,     setQLoading]     = useState(false);

const runRef    = useRef(false);
const portRef   = useRef(portfolio);
const qRef      = useRef<Record<string, any>>({});
const indRef    = useRef<Record<string, any>>({});
const memRef    = useRef<Record<string, any>>({});
const priceHist = useRef<Record<string, number[]>>({});

useEffect(function() { portRef.current = portfolio; }, [portfolio]);
useEffect(function() { qRef.current    = quotes;    }, [quotes]);
useEffect(function() { indRef.current  = indicators;}, [indicators]);
useEffect(function() { memRef.current  = memory;    }, [memory]);

const log = useCallback(function(msg: string, type?: string) {
const ts = new Date().toLocaleTimeString("en-US", { hour12: false });
setSysLog(function(p) { return [{ msg: msg, type: type || "info", ts: ts }].concat(p).slice(0, 400); });
}, []);

const checkMkt = useCallback(function() {
const now = new Date();
const etH = now.getUTCHours() - 4;
const etM = now.getUTCMinutes();
const dow  = now.getUTCDay();
const open = dow >= 1 && dow <= 5 && (etH > 9 || (etH === 9 && etM >= 30)) && etH < 16;
setMktStatus(open ? "open" : "closed");
return open;
}, []);

const loadChart = useCallback(function(ticker: string, range: string) {
const key = ticker + "-" + range;
setChartLoading(function(p) { return Object.assign({}, p, { [key]: true }); });
const cfg = RANGES[range];
fetchYahooHistory(ticker, cfg.range, cfg.interval).then(function(bars) {
if (bars && bars.length > 0) {
setChartBars(function(p) {
const prev = p[ticker] || {};
return Object.assign({}, p, { [ticker]: Object.assign({}, prev, { [range]: bars }) });
});
log("Chart " + ticker + " " + range + ": " + bars.length + " bars", "data");
} else {
log("Chart " + ticker + " " + range + ": no data", "warn");
}
setChartLoading(function(p) { return Object.assign({}, p, { [key]: false }); });
});
}, [log]);

const loadNews = useCallback(function(ticker: string) {
setNewsLoading(function(p) { return Object.assign({}, p, { [ticker]: true }); });
fetchYahooNews(ticker).then(function(items) {
if (items.length > 0) {
setTickerNews(function(p) { return Object.assign({}, p, { [ticker]: items }); });
log("News " + ticker + ": " + items.length + " items", "news");
}
setNewsLoading(function(p) { return Object.assign({}, p, { [ticker]: false }); });
});
}, [log]);

useEffect(function() {
if (!booted) return;
const key = focus + "-" + chartRange;
if (!chartBars[focus] || !chartBars[focus][chartRange]) {
if (!chartLoading[key]) loadChart(focus, chartRange);
}
if (!tickerNews[focus] && !newsLoading[focus]) loadNews(focus);
}, [focus, chartRange, booted]);

const recordOutcome = useCallback(function(ticker: string, entry: number, exit: number, reason: string) {
if (!entry || !exit) return;
const pct = ((exit - entry) / entry) * 100;
const won = pct > 0;
setMemory(function(prev) {
const m = prev[ticker] || { wins: 0, losses: 0, totalPct: 0, recentMistakes: [], recentWins: [] };
const newMistakes = won ? m.recentMistakes : [pct.toFixed(1) + "% loss: " + (reason || "").slice(0, 60)].concat(m.recentMistakes).slice(0, 5);
const newWins     = won ? ["+" + pct.toFixed(1) + "% win: " + (reason || "").slice(0, 60)].concat(m.recentWins).slice(0, 5) : m.recentWins;
return Object.assign({}, prev, { [ticker]: {
wins: m.wins + (won ? 1 : 0), losses: m.losses + (won ? 0 : 1),
totalPct: +(m.totalPct + pct).toFixed(2),
recentMistakes: newMistakes, recentWins: newWins,
}});
});
log("Memory " + ticker + " " + (won ? "WIN +" : "LOSS ") + pct.toFixed(1) + "%", won ? "profit" : "warn");
}, [log]);

const doTrade = useCallback(function(ticker: string, action: string, shares: number, price: number, reason: string) {
if (!shares || shares < 1) return;
setPortfolio(function(prev: any) {
const pos = prev.positions[ticker];
let cash = prev.cash;
const positions = Object.assign({}, prev.positions);
if (action === "BUY") {
const eq     = calcEquity(prev, qRef.current);
const afford = Math.floor(Math.min(eq * 0.35 - (pos ? pos.shares : 0) * price, cash * 0.9) / price);
const final  = Math.min(shares, afford);
if (final < 1) { log("BUY " + ticker + " skipped", "warn"); return prev; }
cash -= price * final;
const ns = (pos ? pos.shares : 0) + final;
const na = pos ? +((pos.avgCost * pos.shares + price * final) / ns).toFixed(2) : +price.toFixed(2);
positions[ticker] = { shares: ns, avgCost: na, stopLoss: pos ? pos.stopLoss : null, target: pos ? pos.target : null };
setTradeCount(function(c) { return c + 1; });
log("BUY " + final + "x" + ticker + " @ $" + price.toFixed(2) + " - " + reason, "trade");
return Object.assign({}, prev, { cash: +cash.toFixed(2), positions: positions,
trades: [{ id: Date.now(), ticker: ticker, action: "BUY", shares: final, price: +price.toFixed(2), reason: reason,
ts: new Date().toLocaleTimeString("en-US", { hour12: false }) }].concat(prev.trades).slice(0, 400) });
}
if (action === "SELL") {
const held = pos ? pos.shares : 0;
const sell = Math.min(shares, held);
if (sell < 1) { log("SELL " + ticker + " skipped", "warn"); return prev; }
cash += price * sell;
const left = held - sell;
if (left <= 0) delete positions[ticker]; else positions[ticker] = Object.assign({}, pos, { shares: left });
setTradeCount(function(c) { return c + 1; });
log("SELL " + sell + "x" + ticker + " @ $" + price.toFixed(2) + " - " + reason, "trade");
if (pos && pos.avgCost) recordOutcome(ticker, pos.avgCost, price, reason);
return Object.assign({}, prev, { cash: +cash.toFixed(2), positions: positions,
trades: [{ id: Date.now(), ticker: ticker, action: "SELL", shares: sell, price: +price.toFixed(2), reason: reason,
ts: new Date().toLocaleTimeString("en-US", { hour12: false }) }].concat(prev.trades).slice(0, 400) });
}
return prev;
});
}, [log, recordOutcome]);

const checkStops = useCallback(function(lq: any) {
const port = portRef.current;
Object.keys(port.positions).forEach(function(t) {
const pos = port.positions[t];
const p = lq[t] && lq[t].c;
if (!p) return;
if (pos.stopLoss && p <= pos.stopLoss) {
log("STOP " + t + " @ $" + p, "warn");
doTrade(t, "SELL", pos.shares, p, "Stop $" + pos.stopLoss);
} else if (pos.target && p >= pos.target) {
const s = Math.floor(pos.shares * 0.65);
if (s > 0) { log("TARGET " + t + " @ $" + p, "profit"); doTrade(t, "SELL", s, p, "Target $" + pos.target); }
}
});
}, [doTrade, log]);

const doFetchQuotes = useCallback(function() {
setQLoading(true);
log("Fetching quotes…", "system");
const newQ: Record<string, any> = {};
const batches: string[][] = [];
for (let i = 0; i < TICKERS.length; i += 6) batches.push(TICKERS.slice(i, i + 6));
let chain: Promise<any> = Promise.resolve();
batches.forEach(function(batch) {
chain = chain.then(function() {
return Promise.allSettled(batch.map(fetchYahooQuote)).then(function(res) {
res.forEach(function(r, i) {
if (r.status === "fulfilled" && r.value) {
const t = batch[i]; newQ[t] = r.value;
const hist = priceHist.current[t] || [];
priceHist.current[t] = hist.concat([r.value.c]).slice(-80);
}
});
});
});
});
return chain.then(function() {
const n = Object.keys(newQ).length;
if (n > 0) {
setQuotes(newQ);
setLastQt(new Date().toLocaleTimeString("en-US", { hour12: false }));
log(n + "/" + TICKERS.length + " quotes loaded", "data");
const ind: Record<string, any> = {};
Object.keys(newQ).forEach(function(t) {
const q = newQ[t];
const h = priceHist.current[t] || [q.c];
if (h.length < 2) return;
const n2 = h.length;
const e9  = calcEMA(h, Math.min(9,  n2));
const e21 = calcEMA(h, Math.min(21, n2));
const e50 = calcEMA(h, Math.min(50, n2));
const rsi = calcRSI(h);
const mc  = calcMACD(h);
const bb  = calcBB(h);
const lb  = bb[n2 - 1];
ind[t] = {
ema9: +e9[n2-1].toFixed(2), ema21: +e21[n2-1].toFixed(2), ema50: +e50[n2-1].toFixed(2),
rsi: rsi[n2-1],
macd: +mc.line[n2-1].toFixed(4), macdSig: +mc.sig[n2-1].toFixed(4), macdHist: +mc.hist[n2-1].toFixed(4),
bbUpper: lb && lb.upper, bbMid: lb && lb.mid, bbLower: lb && lb.lower,
atr: +(q.h - q.l).toFixed(2) || 1,
};
});
setIndicators(ind);
setPortfolio(function(prev: any) {
return Object.assign({}, prev, {
pnlHistory: prev.pnlHistory.slice(-300).concat([{ t: Date.now(), v: calcEquity(prev, newQ) }]),
});
});
checkStops(newQ);
if (checkMkt()) loadChart(focus, "1D");
} else {
log("0 quotes - Yahoo Finance may be blocked by CORS in this browser", "warn");
}
setQLoading(false);
});
}, [log, checkStops, checkMkt, focus, loadChart]);

const runEngine = useCallback(function() {
const q = qRef.current;
if (!Object.keys(q).length) { log("Engine waiting for quotes", "warn"); return Promise.resolve(); }
const ind  = indRef.current;
const port = portRef.current;
const mem  = memRef.current;
const eq   = calcEquity(port, q);
const top  = TICKERS.filter(function(t) { return q[t]; })
.sort(function(a, b) { return Math.abs(q[b].dp) - Math.abs(q[a].dp); }).slice(0, 12);
const held = Object.keys(port.positions);
const uni  = Array.from(new Set(held.concat(top))).slice(0, 16);
const mkt  = uni.map(function(t) {
const qt = q[t], ii = ind[t];
if (!qt) return "";
const pos = port.positions[t];
return t + ":$" + qt.c + "(" + (qt.dp >= 0 ? "+" : "") + qt.dp + "%)|RSI=" + (ii ? ii.rsi : "?") + "|MACDh=" + (ii ? ii.macdHist : "?") + "|EMA9=" + (ii ? ii.ema9 : "?") + "v21=" + (ii ? ii.ema21 : "?") + (pos ? "|HELD " + pos.shares + "@$" + pos.avgCost : "");
}).filter(Boolean).join("\n");
const lrn = Object.keys(mem).length
? "LEARNING:\n" + Object.keys(mem).map(function(t) {
const m = mem[t];
const err = m.recentMistakes.slice(0, 1).map(function(e: string) { return " WARN:" + e; }).join("");
return t + "[" + m.wins + "W/" + m.losses + "L " + m.totalPct.toFixed(1) + "%]" + err;
}).join("\n")
: "No history.";
const prt = "Cash:$" + port.cash.toFixed(0) + " Eq:$" + eq.toFixed(0) + " Pos:[" +
(held.map(function(t) { return t + "(" + port.positions[t].shares + "@$" + port.positions[t].avgCost + ")"; }).join(",") || "none") + "]";

setAiStatus("thinking");
return callClaude(TRADE_SYS, "MARKET:\n" + mkt + "\n\nPORTFOLIO:\n" + prt + "\n\n" + lrn, 900)
  .then(function(text) {
    setAiStatus("ok");
    const parsed = parseJSON(text);
    if (!parsed) { log("Claude: bad JSON", "warn"); setAiStatus("error"); return; }
    setCommentary(parsed.commentary || "");
    setRegime(parsed.regime || "-");
    setHeat(parsed.heat || 0);
    setDecisions(function(prev) {
      return (parsed.decisions || []).map(function(d: any) { return Object.assign({}, d, { ts: Date.now() }); }).concat(prev).slice(0, 80);
    });
    (parsed.decisions || []).forEach(function(d: any) {
      if (!UNIVERSE[d.ticker]) return;
      const price = q[d.ticker] && q[d.ticker].c;
      if (!price) return;
      const sh = Math.max(1, Math.floor(d.shares || 1));
      if (d.action === "BUY" || d.action === "SELL") {
        doTrade(d.ticker, d.action, sh, price, d.reason);
        if (d.action === "BUY") {
          setPortfolio(function(prev: any) {
            const pos = prev.positions[d.ticker];
            if (!pos) return prev;
            const newPos = Object.assign({}, pos, {
              stopLoss: d.stop_loss || +(price * 0.93).toFixed(2),
              target:   d.target    || +(price * 1.09).toFixed(2),
            });
            return Object.assign({}, prev, { positions: Object.assign({}, prev.positions, { [d.ticker]: newPos }) });
          });
        }
      }
    });
  })
  .catch(function(e: any) {
    const msg = e.message || "";
    if (/rate|529|overload/i.test(msg)) { setAiStatus("limited"); log("Claude rate-limited", "warn"); }
    else { setAiStatus("error"); log("Claude: " + msg, "error"); }
  });
}, [doTrade, log]);

useEffect(function() {
checkMkt();
if (!running) return;
runRef.current = true;
log("AXIOM v6 deployed", "system");
doFetchQuotes().then(function() {
if (runRef.current) setTimeout(function() { if (runRef.current) runEngine(); }, 4000);
});
const qT = setInterval(function() { if (runRef.current) { checkMkt(); doFetchQuotes(); } }, 60000);
const tT = setInterval(function() { if (runRef.current) runEngine(); }, 90000);
return function() { runRef.current = false; clearInterval(qT); clearInterval(tT); };
}, [running]);

const totalEq  = calcEquity(portfolio, quotes);
const totalPnL = totalEq - INITIAL_CASH;
const pnlPct   = ((totalEq / INITIAL_CASH - 1) * 100).toFixed(2);
const pnlColor = totalPnL >= 0 ? "#00ff88" : "#ff3355";
const aiColor  = aiStatus === "ok" ? "#00ff88" : aiStatus === "limited" ? "#fbbf24" : aiStatus === "thinking" ? "#60a5fa" : aiStatus === "error" ? "#ff3355" : "#1e3a60";

const S: Record<string, any> = {
root:  { fontFamily: "'JetBrains Mono','Fira Code',monospace", background: "#030508", color: "#aac4e8", display: "flex", flexDirection: "column", height: "100vh", overflow: "hidden" },
hdr:   { background: "#060a14", borderBottom: "1px solid #0e1e38", padding: "8px 18px", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 },
logo:  { fontSize: "16px", fontWeight: 900, letterSpacing: "7px", color: "#00ff88", textShadow: "0 0 20px #00ff8860" },
sub:   { fontSize: "7px", letterSpacing: "3px", color: "#1a3560", marginTop: 1 },
hV:    function(c: string) { return { fontSize: "13px", fontWeight: 900, color: c, textShadow: "0 0 8px " + c + "40" }; },
hL:    { fontSize: "7px", letterSpacing: "2px", color: "#1a3560", marginBottom: 1 },
tabs:  { background: "#04070f", borderBottom: "1px solid #0e1e38", padding: "0 18px", display: "flex", alignItems: "center", flexShrink: 0 },
tab:   function(a: boolean) { return { padding: "7px 12px", fontSize: "8px", letterSpacing: "2px", cursor: "pointer", color: a ? "#00ff88" : "#1e3a60", borderBottom: a ? "2px solid #00ff88" : "2px solid transparent", background: "transparent", border: "none", fontFamily: "inherit" }; },
body:  { display: "flex", flex: 1, overflow: "hidden" },
sb:    { width: "165px", borderRight: "1px solid #0e1e38", overflowY: "auto", background: "#040810", flexShrink: 0 },
main:  { flex: 1, overflowY: "auto", padding: "10px" },
card:  function(bc?: string) { return { background: "#06090f", border: "1px solid " + (bc || "#0e1e38"), borderRadius: 3, padding: "10px", marginBottom: 8 }; },
row:   function(a: boolean) { return { padding: "6px 9px", borderBottom: "1px solid #0a1428", cursor: "pointer", background: a ? "#0a1830" : "transparent", borderLeft: a ? "2px solid #00ff88" : "2px solid transparent" }; },
g:     function(c: string) { return { display: "grid", gridTemplateColumns: c, gap: 8 }; },
mt:    { display: "flex", justifyContent: "space-between", padding: "3px 0", borderBottom: "1px solid #090f1e", fontSize: "10px" },
mL:    { color: "#1e3a60" },
mV:    function(c?: string) { return { color: c || "#aac4e8", fontWeight: 600 }; },
badge: function(c: string) { return { display: "inline-block", padding: "1px 6px", fontSize: "8px", fontWeight: 700, color: c, background: c + "18", border: "1px solid " + c + "30", borderRadius: 2 }; },
btn:   function(v: string) { return { padding: "7px 14px", fontSize: "9px", letterSpacing: "2px", fontWeight: 900, cursor: "pointer", border: "none", borderRadius: 2, fontFamily: "inherit", background: v === "p" ? "#00ff88" : v === "r" ? "#ff335522" : "#0e1e38", color: v === "p" ? "#030508" : v === "r" ? "#ff3355" : "#aac4e8" }; },
rBtn:  function(a: boolean) { return { padding: "4px 10px", fontSize: "8px", letterSpacing: "2px", cursor: "pointer", fontWeight: a ? 900 : 400, color: a ? "#00ff88" : "#1e3a60", background: a ? "#00ff8815" : "transparent", border: a ? "1px solid #00ff8840" : "1px solid #0e1e38", borderRadius: 2, fontFamily: "inherit" }; },
dot:   function(c: string, p: boolean) { return { width: 7, height: 7, borderRadius: "50%", background: c, boxShadow: "0 0 7px " + c, animation: p ? "pulse 1.2s ease-in-out infinite" : "none" }; },
logC:  function(t: string) { return { color: t === "trade" ? "#00ff88" : t === "system" ? "#60a5fa" : t === "error" ? "#ff3355" : t === "warn" ? "#fbbf24" : t === "profit" ? "#e879f9" : t === "data" ? "#34d399" : t === "news" ? "#fb923c" : "#1e3a60", fontSize: "9px", lineHeight: 1.65 }; },
};

if (!booted) return <BootScreen onComplete={function() { setBooted(true); }} />;

// ── Live tab ─────────────────────────────────────────────────────────
function LiveTab() {
const loaded = Object.keys(quotes).length;
return (
<div style={S.g("1.1fr 1fr 1.1fr")}>
<div>
{qLoading && (
<div style={Object.assign({}, S.card("#fbbf2428"), { marginBottom: 8 })}>
<div style={{ fontSize: "9px", color: "#fbbf24", marginBottom: 4 }}>Loading quotes…</div>
<div style={{ height: 3, background: "#111", borderRadius: 2 }}>
<div style={{ height: "100%", width: ((loaded / TICKERS.length) * 100) + "%", background: "linear-gradient(90deg,#fbbf24,#f97316)", transition: "width .4s", borderRadius: 2 }} />
</div>
<div style={{ fontSize: "8px", color: "#1e3a60", marginTop: 3 }}>{loaded}/{TICKERS.length}</div>
</div>
)}
<div style={S.card()}>
<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
<div style={{ fontSize: "7px", letterSpacing: "3px", color: "#1e3a60" }}>AXIOM COMMENTARY</div>
<span style={Object.assign({}, S.badge(aiColor), { fontSize: "7px" })}>AI:{aiStatus.toUpperCase()}</span>
</div>
<div style={{ fontSize: "11px", lineHeight: 1.8, color: "#7aa8d0" }}>{commentary}</div>
<div style={{ display: "flex", gap: 10, marginTop: 8, alignItems: "center" }}>
<span style={S.badge(regime === "BULL" ? "#00ff88" : regime === "BEAR" ? "#ff3355" : "#fbbf24")}>{regime}</span>
<div style={{ flex: 1 }}>
<div style={{ display: "flex", justifyContent: "space-between", fontSize: "8px", marginBottom: 2 }}>
<span style={{ color: "#1e3a60" }}>HEAT</span>
<span style={{ color: heat > 70 ? "#ff3355" : heat > 50 ? "#fbbf24" : "#00ff88" }}>{heat}%</span>
</div>
<div style={{ height: 4, background: "#0a1428", borderRadius: 2, overflow: "hidden" }}>
<div style={{ height: "100%", width: heat + "%", background: heat > 70 ? "#ff3355" : heat > 50 ? "#fbbf24" : "#00ff88", transition: "width .5s" }} />
</div>
</div>
</div>
</div>
<div style={S.card()}>
<div style={{ fontSize: "7px", letterSpacing: "3px", color: "#1e3a60", marginBottom: 6 }}>EQUITY CURVE</div>
<PnlCurve history={portfolio.pnlHistory} />
<div style={{ display: "flex", justifyContent: "space-between", marginTop: 5, fontSize: "10px" }}>
<span style={{ color: "#1e3a60" }}>$100,000 start</span>
<span style={{ color: pnlColor, fontWeight: 900 }}>{totalPnL >= 0 ? "+" : ""}{totalPnL.toFixed(2)} ({pnlPct}%)</span>
</div>
</div>
<div style={S.card()}>
<div style={{ fontSize: "7px", letterSpacing: "3px", color: "#1e3a60", marginBottom: 6 }}>OPEN POSITIONS</div>
{Object.keys(portfolio.positions).length === 0 && <div style={{ color: "#1e3a60", fontSize: "10px" }}>No open positions</div>}
{Object.keys(portfolio.positions).map(function(t) {
const p = portfolio.positions[t];
const price = (quotes[t] && quotes[t].c) || p.avgCost;
const pnl = (price - p.avgCost) * p.shares;
const pct = ((price / p.avgCost - 1) * 100).toFixed(2);
return (
<div key={t} style={{ borderBottom: "1px solid #090f1e", padding: "5px 0" }}>
<div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px" }}>
<span style={{ fontWeight: 900, color: "#fff" }}>{t}</span>
<span style={{ color: pnl >= 0 ? "#00ff88" : "#ff3355", fontWeight: 700 }}>{pnl >= 0 ? "+" : ""}{pnl.toFixed(2)} ({pct}%)</span>
</div>
<div style={{ fontSize: "8px", color: "#1e3a60", marginTop: 2, display: "flex", justifyContent: "space-between" }}>
<span>{p.shares}sh@${p.avgCost} now ${price.toFixed(2)}</span>
<span>SL${p.stopLoss || "-"} T${p.target || "-"}</span>
</div>
<Spark prices={(priceHist.current[t] || [p.avgCost, price])} color={pnl >= 0 ? "#00ff88" : "#ff3355"} w={155} h={22} />
</div>
);
})}
</div>
</div>
<div>
<div style={S.card()}>
<div style={{ fontSize: "7px", letterSpacing: "3px", color: "#1e3a60", marginBottom: 6 }}>AI TRADE DECISIONS</div>
{decisions.length === 0 && <div style={{ color: "#1e3a60", fontSize: "10px" }}>Waiting for first AI cycle…</div>}
{decisions.slice(0, 10).map(function(d, i) {
return (
<div key={i} style={{ borderBottom: "1px solid #090f1e", padding: "5px 0" }}>
<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
<span style={{ fontWeight: 900, fontSize: "12px", color: "#fff" }}>{d.ticker}</span>
<span style={S.badge(ACT_C[d.action] || "#fff")}>{d.action}</span>
</div>
<div style={{ fontSize: "9px", color: "#7aa8d0", lineHeight: 1.5, margin: "2px 0" }}>{d.reason}</div>
<div style={{ fontSize: "8px", color: "#1e3a60", display: "flex", gap: 10 }}>
<span>C:{d.confidence}/10</span><span>SL:${d.stop_loss || "?"}</span><span>T:${d.target || "?"}</span>
</div>
</div>
);
})}
</div>
</div>
<div>
<div style={S.card()}>
<div style={{ fontSize: "7px", letterSpacing: "3px", color: "#1e3a60", marginBottom: 6 }}>LIVE PRICES  {lastQt || "-"}</div>
{TICKERS.map(function(t) {
const q = quotes[t], col = UNIVERSE[t].color, hasPos = !!portfolio.positions[t];
return (
<div key={t} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #090f1e", padding: "3px 0", cursor: "pointer" }}
onClick={function() { setFocus(t); setTab("chart"); }}>
<div>
<span style={{ fontSize: "10px", fontWeight: 900, color: hasPos ? "#fff" : col }}>{t}</span>
{hasPos && <span style={{ fontSize: "6px", color: "#00ff88", marginLeft: 3 }}>*</span>}
<div style={{ fontSize: "6px", color: "#1e3a60" }}>{UNIVERSE[t].sector}</div>
</div>
{q ? (
<div style={{ textAlign: "right" }}>
<div style={{ fontSize: "11px", fontWeight: 700, color: "#fff" }}>${q.c.toFixed(2)}</div>
<div style={{ fontSize: "8px", color: q.dp >= 0 ? "#00ff88" : "#ff3355" }}>{q.dp >= 0 ? "+" : ""}{q.dp}%</div>
</div>
) : (
<span style={{ fontSize: "8px", color: running ? "#fbbf24" : "#1e3a60" }}>{running ? "…" : "-"}</span>
)}
</div>
);
})}
</div>
</div>
</div>
);
}

// ── Chart tab ────────────────────────────────────────────────────────
function ChartTab() {
const q   = quotes[focus];
const ind = indicators[focus];
const col = UNIVERSE[focus].color;
const pos = portfolio.positions[focus];
const bars = (chartBars[focus] && chartBars[focus][chartRange]) || [];
const isLoading = chartLoading[focus + "-" + chartRange];
let bc: number | null = null, bcp: number | null = null;
if (bars.length >= 2) {
bc  = +(bars[bars.length - 1].c - bars[0].c).toFixed(2);
bcp = +((bars[bars.length - 1].c - bars[0].c) / bars[0].c * 100).toFixed(2);
}
return (
<div>
<div style={S.card()}>
<div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 }}>
<div>
<div style={{ fontSize: "24px", fontWeight: 900, color: "#fff", letterSpacing: "2px" }}>{focus}</div>
<div style={{ fontSize: "11px", color: "#1e3a60" }}>{UNIVERSE[focus].name} - {UNIVERSE[focus].sector}</div>
<div style={{ fontSize: "8px", marginTop: 3, color: mktStatus === "open" ? "#00ff88" : "#ff8844" }}>
Market {(mktStatus || "-").toUpperCase()}{mktStatus === "open" ? " - 1D refreshes every 60s" : ""}
</div>
</div>
<div style={{ textAlign: "right" }}>
{q ? (
<div>
<div style={{ fontSize: "26px", fontWeight: 900, color: col }}>${q.c.toFixed(2)}</div>
<div style={{ fontSize: "13px", color: q.dp >= 0 ? "#00ff88" : "#ff3355", fontWeight: 700 }}>
{q.dp >= 0 ? "+" : ""}{q.d} ({q.dp >= 0 ? "+" : ""}{q.dp}%)
</div>
<div style={{ fontSize: "8px", color: "#1e3a60", marginTop: 2 }}>H:${q.h}  L:${q.l}</div>
</div>
) : (
<div style={{ color: "#1e3a60" }}>{running ? "Loading…" : "-"}</div>
)}
</div>
</div>
<div style={{ display: "flex", gap: 6, marginBottom: 10, alignItems: "center" }}>
{Object.keys(RANGES).map(function(r) {
return (
<button key={r} style={S.rBtn(chartRange === r)} onClick={function() {
setChartRange(r);
if (!chartBars[focus] || !chartBars[focus][r]) loadChart(focus, r);
}}>{r}</button>
);
})}
{bc !== null && (
<div style={{ marginLeft: "auto", fontSize: "9px", color: bc >= 0 ? "#00ff88" : "#ff3355" }}>
{bc >= 0 ? "+" : ""}{bc} ({bcp !== null && bcp >= 0 ? "+" : ""}{bcp}%) {chartRange}
</div>
)}
<button onClick={function() { loadChart(focus, chartRange); }} style={Object.assign({}, S.btn(""), { padding: "3px 10px", fontSize: "7px", marginLeft: 4 })}>refresh</button>
</div>
{isLoading ? (
<div style={{ height: 260, display: "flex", alignItems: "center", justifyContent: "center", color: "#1e3a60", fontSize: "10px", background: "#04070f", borderRadius: 3 }}>
Loading {chartRange} chart data…
</div>
) : (
<InteractiveChart bars={bars} color={col} height={340} showEmas={true} />
)}
<div style={{ fontSize: "8px", color: "#1e3a60", marginTop: 5 }}>Hover to inspect price  |  Click range to switch  |  Source: Yahoo Finance</div>
</div>
<div style={S.g("1.2fr 0.8fr")}>
<div>
{pos && (
<div style={Object.assign({}, S.card("#00ff8828"), { marginBottom: 8 })}>
<div style={{ fontSize: "7px", letterSpacing: "3px", color: "#00ff88", marginBottom: 6 }}>ACTIVE POSITION</div>
{[["Shares", pos.shares], ["Avg Cost", "$" + pos.avgCost], ["Current", "$" + (q ? q.c.toFixed(2) : "-")],
["P&L", "$" + ((q ? q.c : pos.avgCost) - pos.avgCost) * pos.shares + ""],
["Return", (((q ? q.c : pos.avgCost) / pos.avgCost - 1) * 100).toFixed(2) + "%"],
["Stop Loss", "$" + (pos.stopLoss || "-")], ["Target", "$" + (pos.target || "-")]].map(function(kv: any[]) {
return (
<div key={kv[0]} style={S.mt}>
<span style={S.mL}>{kv[0]}</span>
<span style={S.mV((kv[0] === "P&L" || kv[0] === "Return") ? ((q && q.c >= pos.avgCost) ? "#00ff88" : "#ff3355") : "#aac4e8")}>{kv[1]}</span>
</div>
);
})}
</div>
)}
<div style={S.card()}>
<div style={{ fontSize: "7px", letterSpacing: "3px", color: "#1e3a60", marginBottom: 6 }}>TECHNICAL INDICATORS</div>
{ind ? (
<div>
{[["RSI (14)", ind.rsi, ind.rsi > 70 ? "#ff3355" : ind.rsi < 30 ? "#00ff88" : "#aac4e8"],
["MACD", ind.macd, ind.macd > 0 ? "#00ff88" : "#ff3355"],
["MACD Sig", ind.macdSig, "#aac4e8"],
["MACD Hist", ind.macdHist, ind.macdHist > 0 ? "#00ff88" : "#ff3355"],
["EMA 9", "$" + ind.ema9, q && q.c > ind.ema9 ? "#00ff88" : "#ff3355"],
["EMA 21", "$" + ind.ema21, q && q.c > ind.ema21 ? "#00ff88" : "#ff3355"],
["EMA 50", "$" + ind.ema50, q && q.c > ind.ema50 ? "#00ff88" : "#ff3355"],
["BB Upper", "$" + (ind.bbUpper || "-"), "#ff8844"],
["BB Mid",   "$" + (ind.bbMid   || "-"), "#fbbf24"],
["BB Lower", "$" + (ind.bbLower || "-"), "#00ff88"],
["ATR", "$" + ind.atr, "#aac4e8"]].map(function(row: any[]) {
return (
<div key={row[0]} style={S.mt}>
<span style={S.mL}>{row[0]}</span>
<span style={S.mV(row[2])}>{row[1]}</span>
</div>
);
})}
<div style={{ marginTop: 8 }}>
<div style={{ height: 5, background: "#090f1e", borderRadius: 2, overflow: "hidden" }}>
<div style={{ height: "100%", width: ind.rsi + "%", background: "linear-gradient(90deg,#00ff88 30%,#fbbf24 70%,#ff3355 100%)", transition: "width .5s" }} />
</div>
<div style={{ display: "flex", justifyContent: "space-between", fontSize: "7px", color: "#1e3a60", marginTop: 2 }}>
<span>0 oversold</span><span>50</span><span>100 overbought</span>
</div>
</div>
</div>
) : (
<div style={{ color: "#1e3a60", fontSize: "10px" }}>{running ? "Loading…" : "Start AXIOM"}</div>
)}
</div>
</div>
<div style={S.card()}>
<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
<div style={{ fontSize: "7px", letterSpacing: "3px", color: "#1e3a60" }}>{focus} NEWS</div>
<div style={{ display: "flex", gap: 6, alignItems: "center" }}>
{newsLoading[focus] && <div style={S.dot("#fbbf24", true)} />}
<button onClick={function() { loadNews(focus); }} style={Object.assign({}, S.btn(""), { padding: "2px 8px", fontSize: "7px" })}>refresh</button>
</div>
</div>
{(tickerNews[focus] || []).length === 0 && (
<div style={{ color: "#1e3a60", fontSize: "10px" }}>
{newsLoading[focus] ? "Loading news…" : "No news - click refresh"}
</div>
)}
{(tickerNews[focus] || []).map(function(n: any, i: number) {
return (
<div key={n.id || i} style={{ borderBottom: "1px solid #090f1e", padding: "7px 0" }}>
<div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
<span style={{ fontSize: "7px", color: "#fb923c", fontWeight: 700 }}>{n.source}</span>
<span style={{ fontSize: "7px", color: "#1e3a60" }}>
{n.time ? new Date(n.time).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : ""}
</span>
</div>
<div style={{ fontSize: "10px", color: "#c8ddf0", lineHeight: 1.6, marginBottom: 3 }}>{n.headline}</div>
<div style={{ display: "flex", gap: 3, flexWrap: "wrap", alignItems: "center" }}>
{(n.tickers || []).filter(function(t: string) { return !!UNIVERSE[t]; }).slice(0, 4).map(function(t: string) {
return <span key={t} style={Object.assign({}, S.badge(UNIVERSE[t].color), { fontSize: "6px" })}>{t}</span>;
})}
{n.url && <a href={n.url} target="_blank" rel="noreferrer" style={{ fontSize: "7px", color: "#60a5fa", marginLeft: "auto", textDecoration: "none" }}>read</a>}
</div>
</div>
);
})}
</div>
</div>
</div>
);
}

// ── Trades tab ───────────────────────────────────────────────────────
function TradesTab() {
return (
<div>
<div style={Object.assign({}, S.g("repeat(4,1fr)"), { marginBottom: 8 })}>
{[["EQUITY", "$" + totalEq.toLocaleString("en-US", { maximumFractionDigits: 0 }), pnlColor],
["P&L", (totalPnL >= 0 ? "+" : "") + totalPnL.toFixed(2) + " (" + pnlPct + "%)", pnlColor],
["CASH", "$" + portfolio.cash.toLocaleString("en-US", { maximumFractionDigits: 0 }), "#60a5fa"],
["TRADES", tradeCount, "#a78bfa"]].map(function(kvc: any[]) {
return (
<div key={kvc[0]} style={S.card()}>
<div style={{ fontSize: "7px", letterSpacing: "2px", color: "#1e3a60", marginBottom: 4 }}>{kvc[0]}</div>
<div style={{ fontSize: "17px", fontWeight: 900, color: kvc[2] }}>{kvc[1]}</div>
</div>
);
})}
</div>
<div style={S.card()}>
<div style={{ fontSize: "7px", letterSpacing: "3px", color: "#1e3a60", marginBottom: 6 }}>TRADE LOG</div>
{portfolio.trades.length === 0 && <div style={{ color: "#1e3a60", fontSize: "10px" }}>No trades yet…</div>}
{portfolio.trades.map(function(t: any) {
return (
<div key={t.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #090f1e", padding: "5px 0" }}>
<div style={{ display: "flex", gap: 10, alignItems: "center" }}>
<span style={Object.assign({}, S.badge(ACT_C[t.action] || "#fff"), { minWidth: 36, textAlign: "center" })}>{t.action}</span>
<div>
<div style={{ fontSize: "11px", fontWeight: 900, color: "#fff" }}>{t.ticker} x {t.shares}</div>
<div style={{ fontSize: "8px", color: "#1e3a60" }}>{t.reason ? t.reason.slice(0, 65) : ""}{t.reason && t.reason.length > 65 ? "…" : ""}</div>
</div>
</div>
<div style={{ textAlign: "right" }}>
<div style={{ fontSize: "12px", fontWeight: 700 }}>${t.price}</div>
<div style={{ fontSize: "8px", color: "#1e3a60" }}>{t.ts}</div>
</div>
</div>
);
})}
</div>
</div>
);
}

// ── Log tab ──────────────────────────────────────────────────────────
function LogTab() {
return (
<div style={S.card()}>
<div style={{ fontSize: "7px", letterSpacing: "3px", color: "#1e3a60", marginBottom: 6 }}>SYSTEM LOG  {sysLog.length} entries</div>
{sysLog.map(function(l: any, i: number) {
return (
<div key={i} style={S.logC(l.type)}>
<span style={{ color: "#0e2040" }}>[{l.ts}]</span> {l.msg}
</div>
);
})}
{sysLog.length === 0 && <div style={{ color: "#1e3a60" }}>Awaiting…</div>}
</div>
);
}

// ── AI Test tab ──────────────────────────────────────────────────────
function AiTestTab() {
const q = quotes[aiTestTicker];
const PRESETS = [
  { label: "Analyze",   prompt: "Analyze " + aiTestTicker + " as a trade candidate. Current price: $" + (q ? q.c.toFixed(2) : "unknown") + ". Give a concise technical and fundamental assessment, key risks, and your conviction rating 1-10." },
  { label: "Bull case", prompt: "Build the strongest bull case for buying " + aiTestTicker + " right now. Include price targets, catalysts, and time horizon." },
  { label: "Bear case", prompt: "Build the strongest bear case against " + aiTestTicker + ". What could cause a 20%+ decline? Be specific about risks and triggers." },
  { label: "Entry?",    prompt: "Should I buy " + aiTestTicker + " today at $" + (q ? q.c.toFixed(2) : "current price") + "? Give me a direct recommendation with entry price, stop loss, and target. Be decisive." },
];
async function runTest(prompt: string) {
  setAiTestBusy(true);
  setAiTestReply("");
  try {
    const sys = "You are AXIOM, an elite quantitative trading AI. Be direct, specific, and data-driven. Format your response clearly with sections. Keep it under 300 words.";
    const r = await fetch("/api/claude", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ system: sys, user: prompt, maxTok: 700 }) });
    const d = await r.json();
    setAiTestReply(d.error ? "Error: " + d.error : d.text || "No response");
  } catch (e: any) {
    setAiTestReply("Error: " + e.message);
  }
  setAiTestBusy(false);
}
function handleSubmit() {
  const p = aiTestInput.trim();
  if (!p) return;
  runTest(p);
}
return (
<div>
<div style={Object.assign({}, S.card(), { marginBottom: 8 })}>
<div style={{ fontSize: "7px", letterSpacing: "3px", color: "#e879f9", marginBottom: 10 }}>CLAUDE AI DIRECT TEST</div>
<div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 10, flexWrap: "wrap" }}>
<div style={{ fontSize: "8px", color: "#1e3a60", marginRight: 4 }}>TICKER:</div>
{TICKERS.slice(0, 12).map(function(t) {
return (
<button key={t} style={Object.assign({}, S.tab(aiTestTicker === t), { padding: "4px 8px", fontSize: "7px" })} onClick={function() { setAiTestTicker(t); }}>
{t}{quotes[t] ? <span style={{ color: quotes[t].dp >= 0 ? "#00ff88" : "#ff3355" }}> {quotes[t].dp >= 0 ? "+" : ""}{quotes[t].dp}%</span> : ""}
</button>
);
})}
</div>
<div style={{ fontSize: "8px", color: "#1e3a60", marginBottom: 6 }}>QUICK ANALYSIS:</div>
<div style={{ display: "flex", gap: 6, marginBottom: 14, flexWrap: "wrap" }}>
{PRESETS.map(function(p) {
return (
<button key={p.label} style={Object.assign({}, S.btn("p"), { fontSize: "8px", padding: "6px 14px", opacity: aiTestBusy ? 0.5 : 1 })} disabled={aiTestBusy} onClick={function() { setAiTestInput(p.prompt); runTest(p.prompt); }}>
{p.label}
</button>
);
})}
</div>
<div style={{ fontSize: "8px", color: "#1e3a60", marginBottom: 6 }}>CUSTOM PROMPT:</div>
<div style={{ display: "flex", gap: 6 }}>
<textarea
value={aiTestInput}
onChange={function(e) { setAiTestInput(e.target.value); }}
placeholder={"Ask anything about " + aiTestTicker + " or any market topic…"}
rows={3}
style={{ flex: 1, background: "#04080f", border: "1px solid #0e1e38", borderRadius: 3, color: "#aac4e8", fontSize: "10px", fontFamily: "'JetBrains Mono',monospace", padding: "8px 10px", resize: "vertical", outline: "none" }}
onKeyDown={function(e) { if (e.key === "Enter" && e.ctrlKey) handleSubmit(); }}
/>
<button style={Object.assign({}, S.btn("p"), { padding: "8px 18px", fontSize: "9px", alignSelf: "flex-end", opacity: aiTestBusy ? 0.5 : 1 })} disabled={aiTestBusy || !aiTestInput.trim()} onClick={handleSubmit}>
{aiTestBusy ? "…" : "ASK"}
</button>
</div>
<div style={{ fontSize: "7px", color: "#0e2040", marginTop: 4 }}>Ctrl+Enter to send</div>
</div>
{(aiTestBusy || aiTestReply) && (
<div style={Object.assign({}, S.card("#e879f912"), { border: "1px solid #e879f930" })}>
<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
<div style={{ fontSize: "7px", letterSpacing: "3px", color: "#e879f9" }}>CLAUDE RESPONSE</div>
{aiTestBusy && <div style={S.dot("#e879f9", true)} />}
</div>
{aiTestBusy ? (
<div style={{ color: "#e879f9", fontSize: "10px", animation: "pulse 1s infinite" }}>Claude is thinking…</div>
) : (
<div style={{ fontSize: "11px", color: "#c8ddf0", lineHeight: 1.9, whiteSpace: "pre-wrap" }}>{aiTestReply}</div>
)}
</div>
)}
{!aiTestBusy && !aiTestReply && (
<div style={Object.assign({}, S.card(), { textAlign: "center", padding: 32, color: "#1e3a60" })}>
<div style={{ fontSize: "32px", marginBottom: 10 }}>⚡</div>
<div style={{ fontSize: "10px", lineHeight: 2 }}>Select a ticker and click a quick analysis preset,<br />or type your own question and click ASK.</div>
</div>
)}
</div>
);
}

// ── Render ───────────────────────────────────────────────────────────
return (
<div style={S.root}>
<style>{`@import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;700;900&display=swap'); * { box-sizing: border-box; scrollbar-width: thin; scrollbar-color: #0e1e38 #030508; } ::-webkit-scrollbar { width: 3px; } ::-webkit-scrollbar-thumb { background: #0e1e38; } @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.25; } }`}</style>
<div style={S.hdr}>
<div>
<div style={S.logo}>AXIOM <span style={{ fontSize: "8px", color: "#e879f9", letterSpacing: "2px" }}>v6</span></div>
<div style={S.sub}>ADAPTIVE  YAHOO FINANCE  CLAUDE AI  INTERACTIVE CHARTS  LIVE NEWS</div>
</div>
<div style={{ display: "flex", gap: 12, alignItems: "center" }}>
{[["EQUITY", "$" + totalEq.toLocaleString("en-US", { maximumFractionDigits: 0 }), pnlColor],
["P&L", (totalPnL >= 0 ? "+" : "") + totalPnL.toFixed(0) + " (" + pnlPct + "%)", pnlColor],
["CASH", "$" + portfolio.cash.toLocaleString("en-US", { maximumFractionDigits: 0 }), "#60a5fa"],
["POS", Object.keys(portfolio.positions).length, "#a78bfa"],
["TRADES", tradeCount, "#e879f9"],
["MARKET", mktStatus || "-", mktStatus === "open" ? "#00ff88" : "#ff8844"],
["AI", aiStatus === "ok" ? "ON" : aiStatus === "limited" ? "LIM" : aiStatus === "thinking" ? "…" : "OFF", aiColor]
].map(function(kvc: any[]) {
return (
<div key={kvc[0]} style={{ textAlign: "center" }}>
<div style={S.hL}>{kvc[0]}</div>
<div style={S.hV(kvc[2])}>{kvc[1]}</div>
</div>
);
})}
<div style={{ display: "flex", gap: 8, alignItems: "center", marginLeft: 4 }}>
<div style={S.dot(running ? "#00ff88" : "#1e3a60", running)} />
<button onClick={function() { setRunning(function(v) { return !v; }); }} style={S.btn(running ? "r" : "p")}>
{running ? "HALT" : "GO LIVE"}
</button>
</div>
</div>
</div>
<div style={S.tabs}>
{[["live", "LIVE"], ["chart", "CHARTS"], ["trades", "TRADES"], ["log", "LOG"], ["aitest", "AI TEST ⚡"]].map(function(idlabel) {
return (
<button key={idlabel[0]} style={S.tab(tab === idlabel[0])} onClick={function() { setTab(idlabel[0]); }}>
{idlabel[1]}
</button>
);
})}
{tab === "chart" && (
<div style={{ display: "flex", gap: 2, marginLeft: 8, overflowX: "auto" }}>
{TICKERS.map(function(t) {
const q = quotes[t];
return (
<button key={t} onClick={function() { setFocus(t); }} style={Object.assign({}, S.tab(focus === t), { padding: "7px 7px", fontSize: "7px" })}>
{t}{q && <span style={{ color: q.dp >= 0 ? "#00ff88" : "#ff3355", marginLeft: 2 }}>{q.dp >= 0 ? "+" : ""}{q.dp}%</span>}
</button>
);
})}
</div>
)}
</div>
<div style={S.body}>
<div style={S.sb}>
<div style={{ padding: "5px 9px", fontSize: "6px", letterSpacing: "2px", color: "#0e2040", borderBottom: "1px solid #0e1e38" }}>
WATCHLIST  {TICKERS.length}
</div>
{TICKERS.map(function(t) {
const q = quotes[t], col = UNIVERSE[t].color, pos = portfolio.positions[t];
return (
<div key={t} style={S.row(focus === t && tab === "chart")} onClick={function() { setFocus(t); setTab("chart"); }}>
<div style={{ display: "flex", justifyContent: "space-between" }}>
<span style={{ fontWeight: 900, fontSize: "10px", color: pos ? "#fff" : col }}>{t}</span>
{q && <span style={{ fontSize: "8px", color: q.dp >= 0 ? "#00ff88" : "#ff3355" }}>{q.dp >= 0 ? "+" : ""}{q.dp}%</span>}
</div>
{q ? <div style={{ fontSize: "11px", fontWeight: 700, color: "#fff", marginTop: 1 }}>${q.c.toFixed(2)}</div>
: <div style={{ fontSize: "8px", color: running ? "#fbbf24" : "#1e3a60", marginTop: 1 }}>{running ? "…" : "-"}</div>}
{pos && <div style={{ fontSize: "6px", color: "#00ff88", marginTop: 1 }}>{pos.shares}sh</div>}
</div>
);
})}
</div>
<div style={S.main}>
{!running && tab === "live" && (
<div style={Object.assign({}, S.card("#00ff8812"), { border: "1px solid #00ff8830", textAlign: "center", padding: 36, marginBottom: 10 })}>
<div style={{ fontSize: "38px", color: "#00ff88", textShadow: "0 0 30px #00ff88", marginBottom: 10 }}>O</div>
<div style={{ fontSize: "13px", color: "#00ff88", fontWeight: 900, letterSpacing: "4px", marginBottom: 8 }}>AXIOM v6 STANDBY</div>
<div style={{ fontSize: "10px", color: "#7aa8d0", lineHeight: 2.2, marginBottom: 22 }}>
Prices + Charts + News: Yahoo Finance (free, no key)<br />
Interactive charts: 1D / 1W / 1Y / ALL  +  hover crosshair + OHLC tooltip<br />
Per-ticker live news with source attribution<br />
AI trading decisions: Claude API every 90s
</div>
<button onClick={function() { setRunning(true); }} style={Object.assign({}, S.btn("p"), { fontSize: "11px", padding: "12px 36px", letterSpacing: "4px" })}>DEPLOY</button>
</div>
)}
{tab === "live"   && <LiveTab />}
{tab === "chart"  && <ChartTab />}
{tab === "trades" && <TradesTab />}
{tab === "log"    && <LogTab />}
{tab === "aitest" && <AiTestTab />}
</div>
</div>
</div>
);
}
