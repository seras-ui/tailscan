import type { TokenReport } from '@/features/token/data-access/cg-api'

export type VerdictLevel = 'green' | 'yellow' | 'red'
export type FindingTone = 'good' | 'warn' | 'bad'

export interface Finding {
  tone: FindingTone
  title: string
  detail: string
}

export interface SafetyReport {
  score: number // 0–100
  level: VerdictLevel
  headline: string
  findings: Finding[]
}

const DAY_MS = 24 * 60 * 60 * 1000

function poolAgeDays(pool: TokenReport['topPool']): number | null {
  if (!pool) return null
  if (typeof pool.ageDays === 'number' && !Number.isNaN(pool.ageDays)) return pool.ageDays
  if (!pool.createdAt) return null
  const created = new Date(pool.createdAt).getTime()
  if (Number.isNaN(created)) return null
  return (Date.now() - created) / DAY_MS
}

export function buildSafetyReport(report: TokenReport): SafetyReport {
  const findings: Finding[] = []
  let score = 100
  const { security } = report.token
  const top10Pct = report.holders.top10Pct
  const liquidityUsd = report.topPool?.liquidityUsd ?? null
  const ageDays = poolAgeDays(report.topPool)
  const trades = report.recentTrades

  if (!security) {
    findings.push({
      tone: 'warn',
      title: 'Authority data unavailable',
      detail: 'CoinGecko did not return mint/freeze authority info for this token, so those checks were skipped.',
    })
  } else {
    if (security.mintAuthority) {
      score -= 30
      findings.push({
        tone: 'bad',
        title: 'Supply can still be minted',
        detail: 'The mint authority is still set. More tokens can be created at any time, diluting holders.',
      })
    } else {
      findings.push({
        tone: 'good',
        title: 'Mint authority revoked',
        detail: 'No one can create new supply beyond what already exists.',
      })
    }
    if (security.freezeAuthority) {
      score -= 25
      findings.push({
        tone: 'bad',
        title: 'Accounts can be frozen',
        detail: 'The freeze authority is still set. Token balances in wallets can be frozen by the issuer.',
      })
    } else {
      findings.push({
        tone: 'good',
        title: 'Freeze authority revoked',
        detail: 'No one can freeze your balance.',
      })
    }
  }

  if (top10Pct == null) {
    findings.push({
      tone: 'warn',
      title: 'Holder concentration unknown',
      detail: 'Top-holder data was unavailable, so distribution could not be scored.',
    })
  } else if (top10Pct >= 80) {
    score -= 25
    findings.push({
      tone: 'bad',
      title: 'Very concentrated holders',
      detail: `The top 10 wallets hold about ${top10Pct.toFixed(1)}% of the supply. A few sellers can crash the price.`,
    })
  } else if (top10Pct >= 50) {
    score -= 10
    findings.push({
      tone: 'warn',
      title: 'Somewhat concentrated holders',
      detail: `The top 10 wallets hold about ${top10Pct.toFixed(1)}% of the supply. Watch for large outgoing transfers.`,
    })
  } else {
    findings.push({
      tone: 'good',
      title: 'Supply is spread out',
      detail: `The top 10 wallets hold about ${top10Pct.toFixed(1)}% of the supply.`,
    })
  }

  if (liquidityUsd == null) {
    findings.push({ tone: 'warn', title: 'Liquidity unknown', detail: 'No pool data was available for this token.' })
  } else if (liquidityUsd < 10_000) {
    score -= 20
    findings.push({
      tone: 'bad',
      title: 'Very thin liquidity',
      detail: `Only about $${formatUsd(liquidityUsd)} in the top pool. A small sell can move the price hard.`,
    })
  } else if (liquidityUsd < 100_000) {
    score -= 10
    findings.push({
      tone: 'warn',
      title: 'Thin liquidity',
      detail: `About $${formatUsd(liquidityUsd)} in the top pool. Expect noticeable price impact on bigger trades.`,
    })
  } else {
    findings.push({
      tone: 'good',
      title: 'Decent liquidity',
      detail: `Roughly $${formatUsd(liquidityUsd)} sits in the top pool (${report.topPool?.dex ?? 'unknown DEX'}).`,
    })
  }

  if (ageDays == null) {
    // no pool age info — neutral, no finding spam
  } else if (ageDays < 1) {
    score -= 15
    findings.push({
      tone: 'bad',
      title: 'Brand-new pool',
      detail: 'The main pool was created less than 24 hours ago. Most tokens this young are high risk.',
    })
  } else if (ageDays < 7) {
    score -= 5
    findings.push({
      tone: 'warn',
      title: 'Very young pool',
      detail: `The main pool is about ${Math.floor(ageDays)} day(s) old. Early pools are easy to manipulate.`,
    })
  } else {
    findings.push({ tone: 'good', title: 'Pool has some history', detail: `The main pool is about ${Math.floor(ageDays)} days old.` })
  }

  if (trades && trades.count > 0) {
    const sellRatio = trades.sells / trades.count
    if (sellRatio >= 0.7) {
      score -= 15
      findings.push({
        tone: 'bad',
        title: 'Heavy sell pressure right now',
        detail: `${trades.sells} of the last ${trades.count} tracked trades were sells.`,
      })
    } else if (sellRatio <= 0.35) {
      findings.push({
        tone: 'good',
        title: 'Buy-side activity recently',
        detail: `${trades.buys} of the last ${trades.count} tracked trades were buys.`,
      })
    } else {
      findings.push({
        tone: 'warn',
        title: 'Mixed recent activity',
        detail: `Of the last ${trades.count} tracked trades, ${trades.buys} were buys and ${trades.sells} were sells.`,
      })
    }
  }

  score = Math.max(0, Math.min(100, score))

  let level: VerdictLevel = 'green'
  let headline = 'Looks healthy — still do your own research.'
  if (score < 40) {
    level = 'red'
    headline = 'High risk. Most wallets should stay away.'
  } else if (score < 70) {
    level = 'yellow'
    headline = 'Caution. Only risk what you can afford to lose.'
  }

  return { score, level, headline, findings }
}

export function formatUsd(value: number): string {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)}B`
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`
  return value.toFixed(0)
}
