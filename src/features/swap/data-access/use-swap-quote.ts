import type { Address } from '@solana/kit'
import { useQuery } from '@tanstack/react-query'

import { fetchJupiterQuote, fetchJupiterTokenDecimals } from '@/features/swap/util/jupiter'

export function useTokenDecimals(mint: string, enabled: boolean) {
  return useQuery({
    enabled,
    queryFn: () => fetchJupiterTokenDecimals(mint),
    queryKey: ['jupiter-token-decimals', mint],
    staleTime: Infinity,
  })
}

export function useSwapQuote({
  outputMint,
  amountLamports,
  slippageBps,
  enabled,
}: {
  outputMint: Address
  amountLamports: bigint | null
  slippageBps: number
  enabled: boolean
}) {
  return useQuery({
    enabled: enabled && amountLamports != null && amountLamports > 0n,
    queryFn: () =>
      fetchJupiterQuote({
        amountLamports: amountLamports ?? 0n,
        outputMint,
        slippageBps,
      }),
    queryKey: ['jupiter-quote', outputMint, amountLamports?.toString(), slippageBps],
    staleTime: 15_000,
  })
}
