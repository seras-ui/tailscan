// TailScan proxy as a Netlify Function — keeps the CoinGecko API key off the device.
// Set COINGECKO_API_KEY in Netlify env. Routes: /api/report/{address}, /health
const API_KEY = process.env.COINGECKO_API_KEY
const BASE_URL = (process.env.COINGECKO_BASE_URL || 'https://pro-api.coingecko.com/api/v3').replace(/\/$/, '')
const NETWORK = process.env.COINGECKO_NETWORK || 'solana'
const TTL_MS = 90_000
const cache = new Map()
const inflight = new Map()

async function cg(pathname, search = '') {
  const res = await fetch(`${BASE_URL}${pathname}${search}`, {
    headers: { accept: 'application/json', 'x-cg-pro-api-key': API_KEY ?? '' },
    signal: AbortSignal.timeout(15_000),
  })
  if (!res.ok) {
    const err = new Error(`CoinGecko returned ${res.status} for ${pathname}`)
    err.status = res.status
    throw err
  }
  return res.json()
}

const num = (v) => { const n = typeof v === 'string' ? Number(v) : v; return typeof n === 'number' && Number.isFinite(n) ? n : null }

function normalizeToken(json) {
  const a = json?.data?.attributes ?? {}
  const security = a.security_info ?? a.security ?? null
  return {
    name: a.name ?? null,
    symbol: a.symbol ?? null,
    priceUsd: num(a.price_usd),
    fdvUsd: num(a.fdv_usd),
    totalSupply: a.total_supply != null ? String(a.total_supply) : null,
    security: security
      ? {
          mintAuthority: security.mint_authority ?? null,
          freezeAuthority: security.freeze_authority ?? null,
          isMintable: typeof security.is_mintable === 'boolean' ? security.is_mintable : null,
        }
      : null,
  }
}

function normalizeHolders(json, totalSupply) {
  const items = Array.isArray(json?.data?.attributes?.holders) ? json.data.attributes.holders : Array.isArray(json?.data) ? json.data : []
  const top = items
    .map((item) => {
      const a = item?.attributes ?? item ?? {}
      const balance = a.balance != null ? Number(a.balance) : null
      let pct = num(a.percentage)
      if (pct == null && balance != null && totalSupply && Number(totalSupply) > 0) {
        pct = (balance / Number(totalSupply)) * 100
      }
      return { address: a.address ?? null, pct }
    })
    .filter((h) => h.address)
    .slice(0, 10)
  const top10Pct = top.reduce((sum, h) => sum + (h.pct ?? 0), 0)
  return { top, top10Pct }
}

function pickTopPool(json) {
  const items = Array.isArray(json?.data) ? json.data : []
  let best = null
  for (const item of items) {
    const a = item?.attributes ?? {}
    const liquidity = num(a.reserve_in_usd) ?? 0
    const address = a.address ?? null
    if (!address) continue
    if (!best || liquidity > best.liquidityUsd) {
      const created = a.pool_created_at ? new Date(a.pool_created_at).getTime() : NaN
      best = {
        address,
        dex: a.dex_id ?? null,
        name: a.name ?? null,
        liquidityUsd: num(a.reserve_in_usd),
        createdAt: a.pool_created_at ?? null,
        ageDays: Number.isNaN(created) ? null : (Date.now() - created) / 86_400_000,
      }
    }
  }
  return best
}

function normalizeTrades(json) {
  const items = Array.isArray(json?.data) ? json.data : []
  let buys = 0
  let sells = 0
  let buyVolume = 0
  let sellVolume = 0
  for (const item of items) {
    const a = item?.attributes ?? {}
    const volume = num(a.volume_in_usd) ?? 0
    if (a.kind === 'sell') {
      sells += 1
      sellVolume += volume
    } else if (a.kind === 'buy') {
      buys += 1
      buyVolume += volume
    }
  }
  return { buys, sells, buyVolumeUsd: buyVolume, sellVolumeUsd: sellVolume, count: items.length }
}

async function buildReport(address) {
  const tokenRes = await cg(`/onchain/networks/${NETWORK}/tokens/${address}`, '?include_security_info=true')
  const token = normalizeToken(tokenRes)
  if (!token.name && !token.symbol) {
    const err = new Error('Token not found on this network')
    err.status = 404
    throw err
  }

  // Security info is not always inlined — try the dedicated endpoint as a fallback.
  if (!token.security) {
    try {
      const sec = await cg(`/onchain/networks/${NETWORK}/tokens/${address}/security`)
      token.security = normalizeToken({ data: { attributes: { security_info: sec?.data?.attributes } } }).security
    } catch {
      // security data stays null — the report shows "unknown" for those checks
    }
  }

  if (!token.security) {
    try {
      const rpc = await fetch('https://api.mainnet-beta.solana.com', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getAccountInfo', params: [address, { encoding: 'jsonParsed' }] }),
        signal: AbortSignal.timeout(15_000),
      })
      const info = (await rpc.json())?.result?.value?.data?.parsed?.info
      if (info) {
        token.security = {
          mintAuthority: info.mintAuthority ?? null,
          freezeAuthority: info.freezeAuthority ?? null,
          isMintable: info.mintAuthority != null,
        }
      }
    } catch {
      // authority data stays null — shown as unknown
    }
  }

  const [holdersRes, poolsRes] = await Promise.allSettled([
    cg(`/onchain/networks/${NETWORK}/tokens/${address}/top_holders`),
    cg(`/onchain/networks/${NETWORK}/tokens/${address}/pools`, '?page=1'),
  ])

  const holders =
    holdersRes.status === 'fulfilled'
      ? normalizeHolders(holdersRes.value, token.totalSupply)
      : { top: [], top10Pct: null }

  const topPool = poolsRes.status === 'fulfilled' ? pickTopPool(poolsRes.value) : null

  let recentTrades = null
  if (topPool?.address) {
    try {
      recentTrades = normalizeTrades(await cg(`/onchain/networks/${NETWORK}/pools/${topPool.address}/trades`, '?page=1'))
    } catch {
      recentTrades = null
    }
  }

  return {
    address,
    generatedAt: new Date().toISOString(),
    token,
    holders,
    topPool,
    recentTrades,
  }
}

function getReport(address) {
  const cached = cache.get(address)
  if (cached && Date.now() - cached.ts < TTL_MS) {
    return Promise.resolve(cached.data)
  }
  let pending = inflight.get(address)
  if (!pending) {
    pending = buildReport(address)
      .then((data) => {
        if (cache.size > 2000) cache.clear()
        cache.set(address, { ts: Date.now(), data })
        return data
      })
      .finally(() => inflight.delete(address))
    inflight.set(address, pending)
  }
  return pending
}


function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })
}

export default async (req) => {
  const url = new URL(req.url)
  try {
    if (url.pathname === '/health') {
      return json(200, { ok: true, hasKey: Boolean(API_KEY), baseUrl: BASE_URL, network: NETWORK })
    }
    const match = url.pathname.match(/^\/api\/report\/([1-9A-HJ-NP-Za-km-z]{32,44})$/)
    if (match && req.method === 'GET') {
      return json(200, await getReport(match[1]))
    }
    return json(400, { error: 'Bad request' })
  } catch (err) {
    const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 502
    if (status === 404) return json(404, { error: 'Token not found on this network' })
    if (status === 401 || status === 402 || status === 403)
      return json(status, { error: 'Upstream API key problem — check COINGECKO_API_KEY on the proxy' })
    if (status === 429) return json(429, { error: 'CoinGecko rate limit hit — try again shortly' })
    return json(502, { error: 'Upstream data error', detail: err.message })
  }
}

export const config = { path: ['/api/report/:address', '/health'] }
