export const WSOL_MINT = "So11111111111111111111111111111111111111112";
export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

export interface DexPoolSnapshot {
  poolAddress: string;
  name: string;
  dexId: string;
  feeTierPct: number;
  baseTokenAddress: string;
  quoteTokenAddress: string;
  baseSymbol: string;
  quoteSymbol: string;
  priceUsd: number;
  quotePriceUsd: number;
  fdvUsd: number;
  reserveUsd: number;
  volume24hUsd: number;
  volume6hUsd: number;
  priceChange24hPct: number;
  txCount24h: number;
  createdAt: string | null;
}

export interface HistoricalCandle {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volumeUsd: number;
}

export interface SolanaPoolL1Info {
  slot: number;
  ownerProgram: string;
  ammProtocolLabel: string;
  lamports: number;
}

export interface JupiterZapQuote {
  swapUsdAmount: number;
  inputMint: string;
  outputMint: string;
  inAmountRaw: string;
  outAmountRaw: string;
  priceImpactPct: number;
  routeDexes: string[];
}

interface CacheItem {
  expiresAt: number;
  data: any;
  sourceTier: "CoinGecko Analyst Pro" | "CoinGecko Onchain v2";
}

const HTTP_CACHE = new Map<string, CacheItem>();
const TTL_MS = 300_000;
const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function num(v: unknown, fallback = 0): number {
  if (v === null || v === undefined || v === "") return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export function inferPoolFeeTierPct(poolName: string, dexId: string): number {
  // Parse explicit fee percentage if present in pool name (e.g. "SOL / USDC 0.04%")
  const match = poolName.match(/(\d+(?:\.\d+)?)\s*%/);
  if (match) {
    const parsed = Number(match[1]);
    if (parsed > 0 && parsed <= 5) return parsed;
  }
  const d = dexId.toLowerCase();
  if (d.includes("orca")) return 0.04;
  if (d.includes("clmm")) return 0.25;
  if (d.includes("meteora")) return 0.20;
  if (d.includes("pump")) return 1.0;
  return 0.30;
}

const KNOWN_AMM_PROGRAMS: Record<string, string> = {
  whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc: "Orca Whirlpool CLMM",
  CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK: "Raydium Concentrated Liquidity (CLMM)",
  LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo: "Meteora DLMM Dynamic Bins",
  "675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8": "Raydium AMM v4",
  Eo7WjKq67rjJQSZxS6z3YkapzY3eMj6Xy8X5EQVn5UaB: "Meteora Dynamic AMM",
  pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA: "PumpSwap AMM",
};

export async function fetchCoinGeckoOnchain(
  path: string,
  apiKey?: string
): Promise<{ data: any; sourceTier: "CoinGecko Analyst Pro" | "CoinGecko Onchain v2" }> {
  const key = (apiKey || process.env.COINGECKO_API_KEY || "").trim();
  const cacheKey = `${key ? "pro" : "pub"}:${path}`;
  const hit = HTTP_CACHE.get(cacheKey);
  if (hit && hit.expiresAt > Date.now()) {
    return { data: hit.data, sourceTier: hit.sourceTier };
  }

  const targets: Array<{
    url: string;
    headers: Record<string, string>;
    tier: "CoinGecko Analyst Pro" | "CoinGecko Onchain v2";
  }> = [];

  if (key) {
    targets.push({
      url: `https://pro-api.coingecko.com/api/v3/onchain${path}`,
      headers: {
        Accept: "application/json",
        "x-cg-pro-api-key": key,
        "User-Agent": "RangeForge-Solana-Quant/1.0",
      },
      tier: "CoinGecko Analyst Pro",
    });
  }

  targets.push({
    url: `https://api.geckoterminal.com/api/v2${path}`,
    headers: {
      Accept: "application/json;version=20230302",
      "User-Agent": "RangeForge-Solana-Quant/1.0",
    },
    tier: "CoinGecko Onchain v2",
  });

  let lastErr: Error | null = null;
  for (const t of targets) {
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const resp = await fetch(t.url, {
          headers: t.headers,
          cache: "no-store",
          signal: AbortSignal.timeout(12000),
        });
        if (resp.status === 429 && attempt < 3) {
          await sleep(2000 * (attempt + 1));
          continue;
        }
        if (!resp.ok) {
          lastErr = new Error(`HTTP ${resp.status} on ${path}`);
          break;
        }
        const json = await resp.json();
        HTTP_CACHE.set(cacheKey, {
          expiresAt: Date.now() + TTL_MS,
          data: json,
          sourceTier: t.tier,
        });
        return { data: json, sourceTier: t.tier };
      } catch (e: any) {
        lastErr = e instanceof Error ? e : new Error(String(e));
        break;
      }
    }
  }

  throw lastErr || new Error(`Failed to fetch CoinGecko Onchain path: ${path}`);
}

function parsePoolNode(node: any): DexPoolSnapshot {
  const a = node?.attributes || {};
  const dexId = node?.relationships?.dex?.data?.id || "solana-dex";
  const baseId = String(node?.relationships?.base_token?.data?.id || "").replace(/^solana_/, "");
  const quoteId = String(node?.relationships?.quote_token?.data?.id || "").replace(/^solana_/, "");
  const rawName = String(a.name || "TOKEN / USDC");
  const parts = rawName.split("/").map((s: string) => s.trim());
  const baseSymbol = parts[0] || "BASE";
  const quoteSymbol = (parts[1] || "QUOTE").split(/\s+/)[0] || "USDC";
  const tx24 =
    num(a.transactions?.h24?.buys) + num(a.transactions?.h24?.sells);

  return {
    poolAddress: a.address || String(node?.id || "").replace(/^solana_/, ""),
    name: rawName,
    dexId,
    feeTierPct: inferPoolFeeTierPct(rawName, dexId),
    baseTokenAddress: baseId,
    quoteTokenAddress: quoteId,
    baseSymbol,
    quoteSymbol,
    priceUsd: num(a.base_token_price_usd ?? a.token_price_usd),
    quotePriceUsd: num(a.quote_token_price_usd, 1),
    fdvUsd: num(a.fdv_usd),
    reserveUsd: num(a.reserve_in_usd),
    volume24hUsd: num(a.volume_usd?.h24),
    volume6hUsd: num(a.volume_usd?.h6),
    priceChange24hPct: num(a.price_change_percentage?.h24),
    txCount24h: tx24,
    createdAt: a.pool_created_at || null,
  };
}

export async function resolvePoolAndSiblings(
  queryOrAddress: string,
  apiKey?: string
): Promise<{
  targetPool: DexPoolSnapshot;
  siblingPools: DexPoolSnapshot[];
  sourceTier: string;
}> {
  const cleaned = queryOrAddress.trim();
  let targetPool: DexPoolSnapshot | null = null;
  let sourceTier = "CoinGecko Onchain v2";

  if (BASE58_RE.test(cleaned)) {
    // Try direct pool lookup first (supports even delisted/dead Solana pools!)
    try {
      const poolRes = await fetchCoinGeckoOnchain(`/networks/solana/pools/${cleaned}`, apiKey);
      sourceTier = poolRes.sourceTier;
      if (poolRes.data?.data) {
        targetPool = parsePoolNode(poolRes.data.data);
      }
    } catch {
      // Might be a token mint address rather than a pool address -> resolve top pools for token
    }

    if (!targetPool) {
      const tokPools = await fetchCoinGeckoOnchain(
        `/networks/solana/tokens/${cleaned}/pools?page=1`,
        apiKey
      );
      sourceTier = tokPools.sourceTier;
      const arr: any[] = Array.isArray(tokPools.data?.data) ? tokPools.data.data : [];
      if (arr.length > 0) {
        const parsed = arr.map(parsePoolNode);
        return {
          targetPool: parsed[0],
          siblingPools: parsed.slice(0, 8),
          sourceTier,
        };
      }
    }
  }

  if (!targetPool) {
    const searchRes = await fetchCoinGeckoOnchain(
      `/search/pools?query=${encodeURIComponent(cleaned)}&network=solana&page=1`,
      apiKey
    );
    sourceTier = searchRes.sourceTier;
    const arr: any[] = Array.isArray(searchRes.data?.data) ? searchRes.data.data : [];
    if (arr.length === 0) {
      throw new Error(`No Solana DEX liquidity pool found on CoinGecko for "${cleaned}".`);
    }
    const parsed = arr.map(parsePoolNode);
    return {
      targetPool: parsed[0],
      siblingPools: parsed.slice(0, 8),
      sourceTier,
    };
  }

  // Fetch competing pools for the same base token on Solana (Raydium vs Orca vs Meteora comparison)
  let siblingPools: DexPoolSnapshot[] = [targetPool];
  if (targetPool.baseTokenAddress) {
    try {
      const sibRes = await fetchCoinGeckoOnchain(
        `/networks/solana/tokens/${targetPool.baseTokenAddress}/pools?page=1`,
        apiKey
      );
      const arr: any[] = Array.isArray(sibRes.data?.data) ? sibRes.data.data : [];
      const parsed = arr.map(parsePoolNode);
      const seen = new Set<string>([targetPool.poolAddress]);
      for (const p of parsed) {
        if (!seen.has(p.poolAddress)) {
          seen.add(p.poolAddress);
          siblingPools.push(p);
        }
      }
    } catch {
      // keep single target pool if sibling lookup fails
    }
  }

  return {
    targetPool,
    siblingPools: siblingPools.slice(0, 8),
    sourceTier,
  };
}

export async function fetchPoolHistoricalCandles(
  poolAddress: string,
  timeframe: "hour" | "day" = "hour",
  limit = 168,
  apiKey?: string
): Promise<HistoricalCandle[]> {
  const res = await fetchCoinGeckoOnchain(
    `/networks/solana/pools/${poolAddress}/ohlcv/${timeframe}?aggregate=1&limit=${limit}`,
    apiKey
  );
  const raw: any[] = res.data?.data?.attributes?.ohlcv_list || [];
  return raw
    .map((r) => ({
      timestamp: Number(r[0]),
      open: Number(r[1]),
      high: Number(r[2]),
      low: Number(r[3]),
      close: Number(r[4]),
      volumeUsd: Number(r[5]),
    }))
    .filter((c) => c.close > 0 && Number.isFinite(c.close))
    .sort((a, b) => a.timestamp - b.timestamp);
}

export async function inspectSolanaPoolL1(poolAddress: string): Promise<SolanaPoolL1Info | null> {
  const rpcUrl = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
  try {
    const resp = await fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getAccountInfo",
        params: [poolAddress, { encoding: "base64" }],
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) return null;
    const json = await resp.json();
    const owner = json?.result?.value?.owner;
    if (!owner) return null;
    return {
      slot: Number(json?.result?.context?.slot ?? 0),
      ownerProgram: owner,
      ammProtocolLabel: KNOWN_AMM_PROGRAMS[owner] || `Solana On-Chain AMM (${owner.slice(0, 6)}..)`,
      lamports: Number(json?.result?.value?.lamports ?? 0),
    };
  } catch {
    return null;
  }
}

export async function fetchJupiterLpZapQuote(params: {
  baseTokenMint: string;
  usdcSwapAmount: number;
}): Promise<JupiterZapQuote | null> {
  const { baseTokenMint, usdcSwapAmount } = params;
  if (!baseTokenMint || baseTokenMint === USDC_MINT || usdcSwapAmount < 1) return null;

  const rawUsdc = Math.max(1_000_000, Math.floor(usdcSwapAmount * 1e6));
  const url = `https://lite-api.jup.ag/swap/v1/quote?inputMint=${USDC_MINT}&outputMint=${baseTokenMint}&amount=${rawUsdc}&slippageBps=50`;
  try {
    const resp = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": "RangeForge-Solana-Quant/1.0" },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) return null;
    const j = await resp.json();
    const dexes: string[] = Array.isArray(j?.routePlan)
      ? Array.from(new Set(j.routePlan.map((r: any) => r?.swapInfo?.label).filter(Boolean)))
      : ["Jupiter Metis Router"];
    return {
      swapUsdAmount: Math.round(usdcSwapAmount * 100) / 100,
      inputMint: USDC_MINT,
      outputMint: baseTokenMint,
      inAmountRaw: String(j.inAmount || rawUsdc),
      outAmountRaw: String(j.outAmount || "0"),
      priceImpactPct: Math.round(Math.abs(Number(j.priceImpactPct || 0) * 100) * 1000) / 1000,
      routeDexes: dexes.slice(0, 3),
    };
  } catch {
    return null;
  }
}
