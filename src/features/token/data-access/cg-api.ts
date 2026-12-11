export interface TokenSecurity {
  mintAuthority: string | null
  freezeAuthority: string | null
  isMintable: boolean | null
}

export interface TopHolder {
  address: string
  pct: number | null
}

export interface TopPool {
  address: string
  dex: string | null
  name: string | null
  liquidityUsd: number | null
  createdAt: string | null
  ageDays: number | null
}

export interface RecentTrades {
  buys: number
  sells: number
  buyVolumeUsd: number
  sellVolumeUsd: number
  count: number
}

export interface TokenReport {
  address: string
  generatedAt: string
  token: {
    name: string | null
    symbol: string | null
    priceUsd: number | null
    fdvUsd: number | null
    totalSupply: string | null
    security: TokenSecurity | null
  }
  holders: {
    top: TopHolder[]
    top10Pct: number | null
  }
  topPool: TopPool | null
  recentTrades: RecentTrades | null
}

const API_URL = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '')

export async function fetchTokenReport(address: string): Promise<TokenReport> {
  if (!API_URL) {
    throw new Error('EXPO_PUBLIC_API_URL is not set. Point it at your TailScan proxy (see README).')
  }
  const res = await fetch(`${API_URL}/api/report/${address}`, {
    signal: AbortSignal.timeout(25_000),
  })
  if (!res.ok) {
    let message = `Request failed (${res.status})`
    try {
      const body = (await res.json()) as { error?: string }
      if (body.error) message = body.error
    } catch {
      // keep the default message
    }
    throw new Error(message)
  }
  return (await res.json()) as TokenReport
}
