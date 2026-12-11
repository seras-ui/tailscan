import Ionicons from '@expo/vector-icons/Ionicons'
import { useRouter } from 'expo-router'
import { useMemo } from 'react'
import { Pressable, Text, View } from 'react-native'

import type { TokenReport } from '@/features/token/data-access/cg-api'
import { buildSafetyReport, formatUsd, type VerdictLevel } from '@/features/token/util/safety-report'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { CoinGeckoAttribution } from '@/features/token/ui/coingecko-attribution'

const LEVEL_STYLES: Record<VerdictLevel, { border: string; bg: string; text: string; icon: string }> = {
  green: { border: 'border-emerald-500', bg: 'bg-emerald-500/10', text: 'text-emerald-600 dark:text-emerald-400', icon: 'checkmark-circle' },
  yellow: { border: 'border-amber-500', bg: 'bg-amber-500/10', text: 'text-amber-600 dark:text-amber-400', icon: 'alert-circle' },
  red: { border: 'border-red-500', bg: 'bg-red-500/10', text: 'text-red-600 dark:text-red-400', icon: 'close-circle' },
}

const TONE_ICON: Record<string, { name: string; color: string }> = {
  good: { name: 'checkmark-circle-outline', color: '#10B981' },
  warn: { name: 'alert-circle-outline', color: '#F59E0B' },
  bad: { name: 'close-circle-outline', color: '#EF4444' },
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-1 gap-1 rounded-xl border border-border p-3">
      <Text className="text-xs uppercase tracking-wide text-muted">{label}</Text>
      <Text className="text-sm font-semibold text-foreground">{value}</Text>
    </View>
  )
}

export function TokenReportView({ report }: { report: TokenReport }) {
  const router = useRouter()
  const safety = useMemo(() => buildSafetyReport(report), [report])
  const ageText = (() => {
    const days = report.topPool?.ageDays
    if (days == null || Number.isNaN(days)) return '—'
    if (days < 1) return '< 1 day'
    if (days < 30) return `${Math.floor(days)} days`
    return `${Math.floor(days / 30)} months`
  })()
  const style = LEVEL_STYLES[safety.level]
  const { token, holders, topPool, recentTrades } = report

  const biasText = recentTrades && recentTrades.count > 0 ? `${recentTrades.buys}B / ${recentTrades.sells}S` : '—'
  const maxHolderPct = Math.max(1, ...(holders.top.map((h) => h.pct ?? 0) as number[]))

  return (
    <View className="gap-6">
      <View className="gap-1">
        <Text className="text-3xl font-bold text-foreground">
          {token.symbol ? `$${token.symbol.toUpperCase()}` : 'Unknown token'}
        </Text>
        <Text className="text-base text-muted">{token.name ?? 'Name unavailable'}</Text>
        <Text className="font-mono text-xs text-muted">{ellipsify(report.address, 8)}</Text>
        <View className="mt-2 flex-row items-baseline gap-2">
          <Text className="text-2xl font-semibold text-foreground">
            {token.priceUsd != null ? `$${token.priceUsd < 0.01 ? token.priceUsd.toPrecision(4) : token.priceUsd.toFixed(4)}` : '—'}
          </Text>
          {token.fdvUsd != null ? <Text className="text-sm text-muted">FDV $${formatUsd(token.fdvUsd)}</Text> : null}
        </View>
      </View>

      <View className={`flex-row items-center gap-4 rounded-2xl border-2 ${style.border} ${style.bg} p-4`}>
        <Ionicons color={style.text.includes('emerald') ? '#10B981' : style.text.includes('amber') ? '#F59E0B' : '#EF4444'} name={style.icon as never} size={36} />
        <View className="flex-1 gap-1">
          <Text className={`text-lg font-bold ${style.text}`}>
            Safety score {safety.score}/100
          </Text>
          <Text className="text-sm leading-5 text-foreground">{safety.headline}</Text>
        </View>
      </View>

      <View className="flex-row gap-3">
        <Stat label="Top pool liquidity" value={topPool?.liquidityUsd != null ? `$${formatUsd(topPool.liquidityUsd)}` : '—'} />
        <Stat label="Pool age" value={ageText} />
      </View>
      <View className="flex-row gap-3">
        <Stat
          label="Top 10 holders"
          value={holders.top10Pct != null ? `${holders.top10Pct.toFixed(1)}% of supply` : '—'}
        />
        <Stat label="Recent trades" value={biasText} />
      </View>

      <View className="gap-3">
        <Text className="text-sm font-semibold uppercase tracking-wide text-muted">The plain-language check</Text>
        {safety.findings.map((finding) => {
          const tone = TONE_ICON[finding.tone]
          return (
            <View className="flex-row items-start gap-3 rounded-xl border border-border p-3" key={finding.title}>
              <Ionicons color={tone.color} name={tone.name as never} size={20} />
              <View className="flex-1 gap-1">
                <Text className="text-sm font-semibold text-foreground">{finding.title}</Text>
                <Text className="text-sm leading-5 text-muted">{finding.detail}</Text>
              </View>
            </View>
          )
        })}
      </View>

      {holders.top.length > 0 ? (
        <View className="gap-3">
          <Text className="text-sm font-semibold uppercase tracking-wide text-muted">Largest holders</Text>
          <View className="gap-2 rounded-xl border border-border p-3">
            {holders.top.slice(0, 5).map((holder) => (
              <View className="flex-row items-center gap-3" key={holder.address}>
                <Text className="w-24 font-mono text-xs text-muted">{ellipsify(holder.address)}</Text>
                <View className="h-2 flex-1 overflow-hidden rounded-full bg-muted/30">
                  <View
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${Math.max(4, ((holder.pct ?? 0) / maxHolderPct) * 100)}%` }}
                  />
                </View>
                <Text className="w-14 text-right text-xs font-semibold text-foreground">
                  {holder.pct != null ? `${holder.pct.toFixed(1)}%` : '—'}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <Pressable className="rounded-xl bg-primary px-5 py-4 active:opacity-80" onPress={() => router.push('./buy')}>
        <Text className="text-center text-base font-bold text-primary-foreground">
          Buy {token.symbol ? `$${token.symbol.toUpperCase()}` : 'this token'} with my wallet
        </Text>
      </Pressable>
      <Pressable className="rounded-xl border border-border px-5 py-3 active:opacity-60" onPress={() => router.back()}>
        <Text className="text-center font-semibold text-foreground">Scan another token</Text>
      </Pressable>

      <CoinGeckoAttribution />
    </View>
  )
}
