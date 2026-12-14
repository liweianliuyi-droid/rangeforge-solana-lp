# RangeForge — Solana Concentrated LP Position Planner & No-Bias DEX Backtester

> **Built for the CoinGecko API × Superteam "Long Tail" Hackathon (`Trading & Financial Markets` Track)**  
> **"The numbers must be right and the risk visible."** RangeForge backtests concentrated liquidity ranges, impermanent loss, rebalance swap bleed, and directional trading rules candle-by-candle on real historical Solana DEX pools—spanning crypto pairs, tokenized stocks (`TSLA`, `NVDA`), tokenized gold (`PAXG`), and even failed/illiquid long-tail pools without survivorship bias.

### 🎬 Official Product Demo Video (1440×900 + Voiceover)
- **Watch Instant Web Player (HTML5 Stream):** **[https://liweianliuyi-droid.github.io/rangeforge-solana-lp/](https://liweianliuyi-droid.github.io/rangeforge-solana-lp/)**
- **Direct MP4 / GitHub Release `v1.0.0`:** **[https://github.com/liweianliuyi-droid/rangeforge-solana-lp/releases/tag/v1.0.0](https://github.com/liweianliuyi-droid/rangeforge-solana-lp/releases/tag/v1.0.0)**

---

## 📸 Product Screenshots (Live Solana Mainnet + CoinGecko Historical OHLCV)

| 01 · Tokenized Equity (`TSLA / USDC` Orca Whirlpool) Backtest | 02 · Tight `±5%` Ticks & `$25K` Jupiter Zap Sizing (`NVDA / SOL`) |
| :---: | :---: |
| ![TSLA Backtest](./docs/screenshots/01-tsla-stock.png) | ![NVDA CLMM](./docs/screenshots/02-nvda-clmm.png) |

| 03 · Tokenized Gold (`PAXG / GLDx`) 90-Day Macro Analysis | 04 · High-Vol Meme Rebalance Bleed & Multi-DEX Comparator |
| :---: | :---: |
| ![PAXG Gold](./docs/screenshots/03-paxg-gold.png) | ![Meme Stress & Venues](./docs/screenshots/04-meme-venues.png) |

---

## What RangeForge Solves

DeFi yield dashboards routinely advertise inflated headline APRs while hiding two destructive realities:
1. **Concentrated Impermanent Loss & Out-of-Range Idle Time:** Tight CLMM ticks boost fee capture while in range, but convert 100% of principal into the depreciating asset below the lower tick.
2. **Rebalance Slippage Bleed & Survivorship Bias:** Auto-recentering vaults on volatile or thin long-tail pools silently lose principal to DEX swap fees and pool-depth price impact (`dx / (Reserve/2 + dx)`).

**RangeForge** models **4 real strategies side-by-side** on the exact same CoinGecko historical OHLCV + Volume tape, displaying **Gross LP Fees**, **Impermanent Loss**, **Swap & Slippage Drag**, **Time-in-Range %**, and **Max Drawdown** right next to every result:
1. **`Passive CLMM (±w%)`** — Fixed concentrated ticks `[Pa, Pb]` with exact Uniswap v3 / Whirlpool virtual-liquidity $L$ valuation and zero rebalance churn.
2. **`Auto-Recentering Vault`** — Re-centers out-of-range ticks around spot while explicitly deducting DEX swap fees and constant-product AMM slippage drag on every rebalance.
3. **`EMA(8/21) Spot Trend Rule`** — Directional momentum rule backtested net of DEX execution fees and pool-depth price impact.
4. **`Initial Basket HODL`** — Passive benchmark holding the exact initial token + quote deposit split.

---

## How CoinGecko API is Used

CoinGecko Onchain & Analyst APIs power every historical backtest, tokenized RWA lookup, and multi-DEX comparison in RangeForge (with visible attribution to [CoinGecko API](https://www.coingecko.com/en/api) throughout the UI):
1. **`GET /onchain/networks/solana/pools/{pool_address}`:** Resolves any active or dead/illiquid Solana pool address (eliminating survivorship bias) to retrieve live reserve depth, fee cues, FDV, and 24h swap volume across crypto, tokenized equities (`TSLA`, `NVDA`), and commodities (`PAXG`).
2. **`GET /onchain/networks/solana/pools/{pool_address}/ohlcv/{hour|day}`:** Supplies up to 168 hourly bars or 90 daily bars of real historical Open, High, Low, Close, and USD Volume to simulate tick-overlap fee accrual, impermanent loss, and strategy drawdowns bar-by-bar.
3. **`GET /onchain/networks/solana/tokens/{mint}/pools`:** Pulls all competing Solana liquidity pools (Raydium CLMM, Orca Whirlpool, Meteora DLMM, Raydium v4) for the same asset so LPs can compare Volume-to-Reserve turnover, concentrated APR, and `$5,000` swap slippage across venues.
4. **`GET /onchain/search/pools?network=solana`:** Enables instant cross-asset search by ticker or pair name.

## How Solana is Used

1. **On-Chain AMM Program & Slot Verification:** Queries Solana Mainnet JSON-RPC (`getAccountInfo`) on every selected pool to verify live mainnet slot numbers and identify the exact on-chain AMM program owner (`Orca Whirlpool CLMM`, `Raydium CLMM`, `Meteora DLMM`, `Raydium AMM v4`).
2. **Jupiter Metis v1 Single-Sided LP Zap Sizer:** Computes the exact base/quote deposit ratio required by the selected `[Pa, Pb]` CLMM ticks and fetches a live Solana swap quote (`lite-api.jup.ag/swap/v1/quote`) for zapping single-sided `USDC` into the base leg with pre-trade price impact visibility.
3. **Solana Wallet Connection:** Supports injected Solana wallets (`Phantom`, `Solflare`) for seamless LP workflow integration.

---

## Setup Steps

```bash
# 1. Clone repository and install dependencies
git clone https://github.com/liweianliuyi-droid/rangeforge-solana-lp.git
cd rangeforge-solana-lp
pnpm install

# 2. Copy .env.example (no real keys committed; runs out-of-the-box via CoinGecko Onchain v2,
#    or add your CoinGecko Analyst Pro key for deeper historical windows & Pro rate limits)
cp .env.example .env.local

# 3. Start development server (or pnpm build && pnpm start)
pnpm dev
# Open http://localhost:3000
```

*Attribution: Market and historical onchain pool data powered by [CoinGecko API](https://www.coingecko.com/en/api).*

---

## License

MIT License — see [LICENSE](./LICENSE).
