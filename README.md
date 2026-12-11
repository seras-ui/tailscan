# TailScan — Scan before you buy

**A Solana Mobile app (Seeker / Android) that turns a token QR code into a plain-language safety check in about two seconds — powered by CoinGecko data at its core and Solana as the backbone.**

Point your camera at any Solana token address (or paste one), and TailScan reads the token's authority setup, holder concentration, top-pool liquidity, pool age and recent buy/sell pressure — then scores it 0–100 and explains every flag in words a human understands. If it still looks good, you can buy it on the spot through your own wallet via Mobile Wallet Adapter, routed through Jupiter.

Built for the **Long Tail hackathon — Solana Mobile × CoinGecko** track.

**Demo video:** https://youtu.be/f_BDnkl0iGM

**APK:** https://github.com/seras-ui/tailscan/releases/tag/v1.0.0

**Live proxy:** https://tailscan-proxy.netlify.app

## Why it only makes sense on a phone

- The core loop starts with the **camera**: scan a token QR from a friend's screen, a website, or a poster — no typing 44-character addresses.
- The wallet that signs the buy is the **wallet in your pocket**, connected over Mobile Wallet Adapter (or Seeker Connect on a Seeker).
- A safety check is only useful **at the moment of impulse** — standing in a chat, at a meetup, scrolling X. That moment happens on a phone, not a desktop tab.

## How CoinGecko API is used

CoinGecko data *is* the product — the report you see is entirely derived from the onchain endpoints of the CoinGecko API (network: `solana`), fetched through the app-owned proxy in [`/server`](./server) so **no API key ever ships in the APK**:

| Product surface | CoinGecko endpoint (via proxy) |
|---|---|
| Token name, symbol, live price, FDV | `GET /onchain/networks/solana/tokens/{address}?include_security_info=true` |
| Mint / freeze authority, mintability (security flags) | token info `security_info` (+ dedicated `/security` fallback) |
| Holder concentration & top-holders list | `GET /onchain/networks/solana/tokens/{address}/top_holders` |
| Top pool by liquidity, DEX, pool age | `GET /onchain/networks/solana/tokens/{address}/pools` |
| Recent buy vs. sell pressure | `GET /onchain/networks/solana/pools/{pool}/trades` |

The proxy aggregates these into one `GET /api/report/{address}` response (90-second in-memory cache), normalizes the schema, and passes upstream errors through honestly. Wherever data is shown in the app, it carries the **"Market data by CoinGecko API"** attribution, per the [CoinGecko attribution guide](https://www.coingecko.com/en/api/attribution-guide).

## How Solana Mobile is used

- Scaffolded from the official **`expo-kit-wallet` template** (`npx solana-mobile@latest create`, template `expo-kit-wallet`) — Expo + React Native + Solana Kit + Uniwind, with Mobile Wallet Adapter already wired.
- **Mobile Wallet Adapter** (`@wallet-ui/react-native-kit`): connect, authorize, and — for the buy flow — `signAndSendTransaction` so the swap transaction built by Jupiter is signed and sent by the user's own wallet. TailScan never sees a key.
- **Devnet ⇄ mainnet cluster switching** built in: the check works on any cluster; the swap is gated to mainnet-beta (Jupiter is mainnet-only) with an in-app nudge to switch.
- The app is a real **native Android app** (Expo dev client / APK), not a wrapped web view.

## Architecture

```
┌──────────────┐   /api/report/{address}   ┌───────────────┐   x-cg-pro-api-key   ┌──────────────────┐
│  TailScan    │ ─────────────────────────▶│  TailScan     │ ───────────────────▶ │  CoinGecko API   │
│  (Expo APK)  │                           │  proxy        │                      │  (Analyst plan)  │
│              │ ◀─────────────────────────│  (/server)    │ ◀─────────────────── │                  │
└──────┬───────┘                           └───────────────┘                      └──────────────────┘
       │ signAndSendTransaction (MWA)
       ▼
┌──────────────┐   quote + swap tx        ┌──────────────────┐
│  User wallet │                          │  Jupiter v6 API  │
│ (Fake Wallet,│ ◀─────────────────────── │  (public)        │
│  Seeker, …)  │                          └──────────────────┘
└──────────────┘
```

- `EXPO_PUBLIC_API_URL` (public, keyless) points the app at your proxy.
- The CoinGecko key lives only in the proxy's environment. **Never commit it, never bundle it.**

## Repo layout

```
src/
  app/                    Expo Router routes
    (scan)/               Scan tab: camera QR, token report, buy
    (wallet)/             Template wallet tab (balance, activity)
    settings/             Cluster settings
  features/
    scan/                 Camera QR + address paste
    token/                Proxy client, report hook, safety-score engine, report UI
    swap/                 Jupiter quote + MWA-signed swap
    wallet/ …             From the official template (MWA flow, balance, activity)
server/                   Zero-dependency Node proxy (keeps the API key off the APK)
```

## Setup

Prereqs: Node 20+, and for on-device builds the [Android toolchain](https://docs.solanamobile.com/getting-started/development-setup) (or use EAS — no Android Studio needed).

```bash
# 1. App
npm install
cp .env.example .env        # set EXPO_PUBLIC_API_URL to your proxy URL

# 2. Proxy (new terminal)
cd server
cp .env.example .env        # put your COINGECKO_API_KEY here
npm start                   # serves on :8787

# 3. Run on an Android device/emulator with a wallet
npm run android             # dev build; use the Fake Wallet for testing
```

### Deploy the proxy (so the APK works anywhere)

Any Node host works. Examples:

- **Netlify (used by the submitted APK)**: the proxy also ships as a Netlify Function (`netlify/functions/report.mjs`, routes `/api/report/{address}` and `/health`). Deploy this repo to Netlify and set `COINGECKO_API_KEY` in the site env. The submitted APK points at `https://tailscan-proxy.netlify.app`.
- **Render / Railway / Fly.io**: new service from this repo, root `server/`, start command `node src/index.js` (a `Dockerfile` is included), set `COINGECKO_API_KEY`.
- **Cloudflare Workers / local tunnel** for development: tunnel `localhost:8787` and point `.env` at the tunnel URL.

### Build the APK

```bash
# Option A: EAS Build (cloud, easiest)
npx eas-cli build -p android --profile apk     # attach the resulting APK to a GitHub release

# Option B: local
npm run android:build   # generates android/, then build an APK in Android Studio
```

## Demo script (3-minute video)

1. **0:00–0:20** — Open TailScan on the device; show the Scan tab. Explain the idea in one sentence.
2. **0:20–0:50** — Scan a token QR (or paste an address). Watch the report load: score banner, authority flags, holder bars, liquidity, recent trade bias.
3. **0:50–1:40** — Show a second token with a *bad* score and walk through why (mint authority set, top-10 concentration, thin liquidity) — contrast is the story.
4. **1:40–2:30** — On the good token: tap Buy, enter SOL amount, quote appears, connect wallet via MWA (show the wallet approve prompt), sign — success toast → open the transaction on Solscan.
5. **2:30–3:00** — Point out the CoinGecko attribution, mention the proxy keeps the key out of the APK, wrap up.

## Security notes

- No CoinGecko key (or any secret) is bundled in the APK; the app only talks to your proxy.
- The swap is non-custodial end to end: Jupiter builds the transaction, the user's wallet signs and sends it.

## Credits

- [Solana Mobile templates](https://templates.solanamobile.com) (`expo-kit-wallet`) — app scaffold + MWA wiring
- [CoinGecko API](https://www.coingecko.com/en/api) — market, security, holder, pool and trade data
- [Jupiter](https://jup.ag) — swap routing
