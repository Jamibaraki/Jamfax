const express = require("express");
const cors = require("cors");

//caching
const fs = require("fs");
const path = require("path");
const MATCHES_CACHE_FILE = path.join(__dirname, "matches-cache.json");

//config
var config = require('./config');

//weather call
const key=config.weather_api_key;
const base="https://api.weatherapi.com/v1/";
const weather_endpoint="forecast.json?days=3&q="
const parameters=config.weather_location;
const weather_url=base+weather_endpoint+parameters+"&key="+key;

//sports call
const sports_url_base="https://api.football-data.org/v4/";
const team = config.team;
const endpoint="teams/"+team+"/matches?status=SCHEDULED&limit=5";
const app = express();


//stocks call
const STOCKS_CACHE_FILE = path.join(__dirname, "stocks-cache.json");
const STOCKS_CACHE_MS = 6 * 60 * 60 * 1000; // 6 hours

function readStocksCache() {
  try {
    if (!fs.existsSync(STOCKS_CACHE_FILE)) return null;
    return JSON.parse(fs.readFileSync(STOCKS_CACHE_FILE, "utf8"));
  } catch (err) {
    console.error("Could not read stocks cache:", err.message);
    return null;
  }
}

function writeStocksCache(payload) {
  try {
    fs.writeFileSync(STOCKS_CACHE_FILE, JSON.stringify(payload, null, 2), "utf8");
  } catch (err) {
    console.error("Could not write stocks cache:", err.message);
  }
}

function isStocksCacheValid(cache) {
  if (!cache || !cache.savedAt || !Array.isArray(cache.stocks)) return false;
  const age = Date.now() - new Date(cache.savedAt).getTime();
  return age < STOCKS_CACHE_MS;
}

async function fetchFinnhubQuote(symbol, apiKey) {
  const url =
    "https://finnhub.io/api/v1/quote?" +
    new URLSearchParams({ symbol, token: apiKey });

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Finnhub HTTP ${response.status} for ${symbol}`);
  }

  const data = await response.json();

  // Free tier / unknown symbol often returns all zeros
  if (data.c == null || (data.c === 0 && data.pc === 0 && !data.t)) {
    throw new Error(`No quote data for ${symbol}`);
  }

  return {
    symbol,
    price: data.c,
    change: data.d,
    changePercent: data.dp,
    high: data.h,
    low: data.l,
    open: data.o,
    previousClose: data.pc,
    timestamp: data.t ? new Date(data.t * 1000).toISOString() : null
  };
}









function readMatchesCache() {
  try {
    if (!fs.existsSync(MATCHES_CACHE_FILE)) return null;
    const raw = fs.readFileSync(MATCHES_CACHE_FILE, "utf8");
    return JSON.parse(raw);
  } catch (err) {
    console.error("Could not read matches cache:", err.message);
    return null;
  }
}

function writeMatchesCache(apiData) {
  try {
    const payload = {
      savedAt: new Date().toISOString(),
      data: apiData
    };
    fs.writeFileSync(MATCHES_CACHE_FILE, JSON.stringify(payload, null, 2), "utf8");
  } catch (err) {
    console.error("Could not write matches cache:", err.message);
  }
}

function isMatchesCacheValid(cache) {
  if (!cache || !cache.data) return false;

  const matches = cache.data.matches || [];
  if (matches.length === 0) return false; // nothing scheduled, so refetch

  // Earliest upcoming match time
  const timestamps = matches
    .map(m => m.utcDate)
    .filter(Boolean)
    .map(d => new Date(d).getTime())
    .filter(t => !Number.isNaN(t));

  if (timestamps.length === 0) return false;

  const earliest = Math.min(...timestamps);
  const now = Date.now();

  // Cache is valid until the earliest match starts
  return now < earliest;
}



app.use(cors());

app.get("/weather", async (req, res) => {
  const response = await fetch(
    weather_url,

  );

  const data = await response.json();
  res.json(data);
});



app.get("/matches", async (req, res) => {
  try {
    const cache = readMatchesCache();

    if (isMatchesCacheValid(cache)) {
      console.log("Serving matches from cache");
      return res.json(cache.data);
    }

    console.log("Fetching fresh matches from API");
    const response = await fetch(sports_url_base + endpoint, {
      headers: {
        "X-Auth-Token": config.token
      }
    });

    if (!response.ok) {
      throw new Error(`Football API error: ${response.status}`);
    }

    const data = await response.json();
    writeMatchesCache(data);
    res.json(data);
  } catch (err) {
    console.error("Matches error:", err.message);

    // Optional: fall back to stale cache if live fetch fails
    const cache = readMatchesCache();
    if (cache?.data) {
      console.log("Serving stale matches cache after error");
      return res.json(cache.data);
    }

    res.status(500).json({ error: "Could not load matches" });
  }
});


app.get("/stocks", async (req, res) => {
  try {
    const cache = readStocksCache();

    if (isStocksCacheValid(cache)) {
      console.log("Serving stocks from cache");
      return res.json({
        updatedAt: cache.savedAt,
        cached: true,
        stocks: cache.stocks
      });
    }

    const symbols = (config.stocks || []).slice(0, 5);
    if (!symbols.length) {
      return res.status(400).json({ error: "No stocks configured" });
    }
    if (!config.finnhub_key) {
      return res.status(500).json({ error: "Finnhub key not configured" });
    }

    console.log("Fetching fresh stocks from Finnhub");
    const stocks = [];

    for (const symbol of symbols) {
      try {
        const quote = await fetchFinnhubQuote(symbol, config.finnhub_key);
        stocks.push(quote);
      } catch (err) {
        console.error(`Skip ${symbol}:`, err.message);
        stocks.push({ symbol, error: err.message, price: null });
      }
    }

    if (!stocks.some((s) => s.price != null)) {
      throw new Error("No stock quotes returned");
    }

    const savedAt = new Date().toISOString();
    writeStocksCache({ savedAt, stocks });

    res.json({ updatedAt: savedAt, cached: false, stocks });
  } catch (err) {
    console.error("Stocks error:", err.message);

    const cache = readStocksCache();
    if (cache?.stocks) {
      console.log("Serving stale stocks cache after error");
      return res.json({
        updatedAt: cache.savedAt,
        cached: true,
        stale: true,
        stocks: cache.stocks
      });
    }

    res.status(500).json({ error: "Could not load stocks" });
  }
});







app.listen(3000, () => {
  console.log("Proxy running on http://localhost:3000");
});