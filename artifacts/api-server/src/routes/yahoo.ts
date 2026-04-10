import { Router } from "express";

const router = Router();

const YAHOO_HEADERS = {
  Accept: "application/json",
  "User-Agent": "Mozilla/5.0 (compatible; AxiomBot/1.0)",
};

router.get("/yahoo/quote/:ticker", async (req, res) => {
  const { ticker } = req.params;
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${ticker}?interval=1d&range=5d`;
    const r = await fetch(url, { headers: YAHOO_HEADERS });
    if (!r.ok) {
      res.status(r.status).json({ error: "Yahoo Finance error" });
      return;
    }
    const d = await r.json();
    res.json(d);
  } catch (err: any) {
    req.log.error({ err }, "Yahoo quote error");
    res.status(500).json({ error: err.message });
  }
});

router.get("/yahoo/history/:ticker", async (req, res) => {
  const { ticker } = req.params;
  const { range, interval } = req.query as { range: string; interval: string };
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${ticker}?interval=${interval}&range=${range}`;
    const r = await fetch(url, { headers: YAHOO_HEADERS });
    if (!r.ok) {
      res.status(r.status).json({ error: "Yahoo Finance error" });
      return;
    }
    const d = await r.json();
    res.json(d);
  } catch (err: any) {
    req.log.error({ err }, "Yahoo history error");
    res.status(500).json({ error: err.message });
  }
});

router.get("/yahoo/news/:ticker", async (req, res) => {
  const { ticker } = req.params;
  try {
    const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${ticker}&newsCount=10&enableFuzzyQuery=false`;
    const r = await fetch(url, { headers: YAHOO_HEADERS });
    if (!r.ok) {
      res.status(r.status).json({ error: "Yahoo Finance error" });
      return;
    }
    const d = await r.json();
    res.json(d);
  } catch (err: any) {
    req.log.error({ err }, "Yahoo news error");
    res.status(500).json({ error: err.message });
  }
});

export default router;
