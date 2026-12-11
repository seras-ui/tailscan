import Ionicons from '@expo/vector-icons/Ionicons'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { address as toAddress } from '@solana/kit'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'expo-router'
import { useToast } from 'heroui-native/toast'
import { useMemo, useState } from 'react'
import { Linking, Pressable, Text, TextInput, View } from 'react-native'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { useSwapQuote, useTokenDecimals } from '@/features/swap/data-access/use-swap-quote'
import { DEFAULT_SLIPPAGE_BPS, fetchJupiterSwapTransaction } from '@/features/swap/util/jupiter'
import type { TokenReport } from '@/features/token/data-access/cg-api'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { formatError } from '@/features/wallet/util/format-error'

export function SwapFeature({ report }: { report: TokenReport }) {
  const wallet = useMobileWallet()
  const { account, client, connect } = wallet
  const { cluster } = useAppCluster()
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const [solAmount, setSolAmount] = useState('')
  const isMainnet = cluster.id === 'solana:mainnet'

  const amountLamports = useMemo(() => {
    const parsed = Number.parseFloat(solAmount)
    if (!Number.isFinite(parsed) || parsed <= 0) return null
    return BigInt(Math.round(parsed * 1_000_000_000))
  }, [solAmount])

  const outputMint = toAddress(report.address)
  const symbol = report.token.symbol ? `$${report.token.symbol.toUpperCase()}` : 'token'

  const decimals = useTokenDecimals(outputMint, isMainnet)
  const quote = useSwapQuote({
    amountLamports,
    enabled: isMainnet,
    outputMint,
    slippageBps: DEFAULT_SLIPPAGE_BPS,
  })

  const swap = useMutation({
    mutationFn: async () => {
      if (!account) throw new Error('Connect your wallet first.')
      if (!quote.data) throw new Error('No quote yet — enter an amount and wait for the quote to load.')
      const transaction = await fetchJupiterSwapTransaction({ quote: quote.data, userPublicKey: account.address })
      const {
        context: { slot },
      } = await client.rpc.getLatestBlockhash({ commitment: 'confirmed' }).send()
      const signatures = await wallet.signAndSendTransaction(transaction, slot)
      const first = Array.isArray(signatures) ? signatures[0] : signatures
      return typeof first === 'string' ? first : String(first)
    },
    onError: (error) => {
      toast.show({
        description: formatError(error),
        duration: 'persistent',
        label: 'Swap failed',
        placement: 'bottom',
        variant: 'danger',
      })
    },
    onSuccess: (signature) => {
      queryClient.invalidateQueries({ queryKey: ['get-balance'] })
      toast.show({
        description: 'Open the transaction on Solscan to confirm.',
        duration: 'persistent',
        label: `Bought ${symbol}`,
        onActionPress: ({ hide }) => {
          hide()
          void Linking.openURL(`https://solscan.io/tx/${signature}`)
        },
        actionLabel: 'View',
        placement: 'bottom',
        variant: 'success',
      })
    },
  })

  const outAmount = quote.data && decimals.data != null ? Number(quote.data.outAmount) / 10 ** decimals.data : null
  const canSwap = Boolean(isMainnet && account && amountLamports && quote.data && !swap.isPending)

  return (
    <ShellUiPage contentContainerClassName="gap-6 py-4">
      {!isMainnet ? (
        <View className="flex-row items-start gap-2 rounded-xl bg-amber-500/10 p-3">
          <Ionicons color="#F59E0B" name="warning-outline" size={18} />
          <Text className="flex-1 text-sm leading-5 text-amber-600 dark:text-amber-400">
            Swaps run on mainnet-beta. Switch the cluster with the selector on the Scan tab, then come back — the
            check itself works on every cluster.
          </Text>
        </View>
      ) : null}

      <View className="gap-1">
        <Text className="text-2xl font-bold text-foreground">Buy {symbol}</Text>
        <Text className="font-mono text-xs text-muted">{ellipsify(outputMint, 8)}</Text>
        {report.token.priceUsd != null ? (
          <Text className="text-sm text-muted">Last traded around ${report.token.priceUsd.toPrecision(4)}</Text>
        ) : null}
      </View>

      <View className="gap-3">
        <Text className="text-sm font-semibold uppercase tracking-wide text-muted">You pay</Text>
        <TextInput
          keyboardType="decimal-pad"
          className="rounded-xl border border-border bg-background px-4 py-3 text-2xl font-semibold text-foreground"
          onChangeText={setSolAmount}
          placeholder="0.0"
          placeholderTextColor="#9CA3AF"
          value={solAmount}
        />
        <Text className="text-xs text-muted">SOL · routed through Jupiter Aggregator</Text>
      </View>

      <View className="items-center">
        <Ionicons color="#9CA3AF" name="arrow-down" size={20} />
      </View>

      <View className="gap-3 rounded-2xl border border-border p-4">
        <Text className="text-sm font-semibold uppercase tracking-wide text-muted">You receive (estimate)</Text>
        {quote.isLoading ? <Text className="text-base text-muted">Fetching quote…</Text> : null}
        {quote.isError ? <Text className="text-base text-red-500">{formatError(quote.error)}</Text> : null}
        {outAmount != null ? (
          <>
            <Text className="text-3xl font-bold text-foreground">
              {outAmount.toLocaleString('en-US', { maximumSignificantDigits: 6 })} {report.token.symbol?.toUpperCase()}
            </Text>
            {quote.data ? (
              <Text className="text-xs text-muted">
                Price impact {Number(quote.data.priceImpactPct).toFixed(2)}% · slippage {(DEFAULT_SLIPPAGE_BPS / 100).toFixed(1)}%
              </Text>
            ) : null}
          </>
        ) : null}
        {!amountLamports && !quote.isLoading ? (
          <Text className="text-base text-muted">Enter a SOL amount to get a quote.</Text>
        ) : null}
      </View>

      {!account ? (
        <WalletUiConnectButton connect={connect} size="lg">
          Connect wallet to buy
        </WalletUiConnectButton>
      ) : (
        <Pressable
          className={`rounded-xl px-5 py-4 ${canSwap ? 'bg-primary active:opacity-80' : 'bg-muted/40'}`}
          disabled={!canSwap}
          onPress={() => swap.mutate()}
        >
          <Text
            className={`text-center text-base font-bold ${canSwap ? 'text-primary-foreground' : 'text-muted'}`}
          >
            {swap.isPending ? 'Waiting for wallet approval…' : `Buy ${symbol}`}
          </Text>
        </Pressable>
      )}

      <Text className="text-xs leading-5 text-muted">
        The transaction is built by Jupiter and signed and sent by your own wallet through Mobile Wallet Adapter.
        TailScan never touches your keys.
      </Text>

      <Link href="https://jup.ag" target="_blank">
        <Text className="text-xs text-muted">Swaps powered by Jupiter</Text>
      </Link>
    </ShellUiPage>
  )
}
