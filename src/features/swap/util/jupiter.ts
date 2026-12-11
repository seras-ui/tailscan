import { address, getBase64Encoder, getTransactionDecoder, type Address, type Transaction } from '@solana/kit'

export const SOL_MINT: Address = address('So11111111111111111111111111111111111111112')
export const DEFAULT_SLIPPAGE_BPS = 150

const JUPITER_QUOTE_URL = 'https://quote-api.jup.ag/v6/quote'
const JUPITER_SWAP_URL = 'https://quote-api.jup.ag/v6/swap'
const JUPITER_TOKEN_URL = 'https://tokens.jup.ag/token'

export interface JupiterQuote {
  inputMint: string
  outputMint: string
  outAmount: string
  priceImpactPct: string
  // Raw quote response is passed back to /swap verbatim.
  raw: Record<string, unknown>
}

export async function fetchJupiterQuote({
  outputMint,
  amountLamports,
  slippageBps,
}: {
  outputMint: Address
  amountLamports: bigint
  slippageBps: number
}): Promise<JupiterQuote> {
  const params = new URLSearchParams({
    inputMint: SOL_MINT,
    outputMint,
    amount: amountLamports.toString(),
    slippageBps: String(slippageBps),
  })
  const res = await fetch(`${JUPITER_QUOTE_URL}?${params.toString()}`, { signal: AbortSignal.timeout(15_000) })
  if (!res.ok) {
    throw new Error(`Jupiter quote failed (${res.status})`)
  }
  const raw = (await res.json()) as Record<string, unknown>
  if (typeof raw.outAmount !== 'string' || typeof raw.priceImpactPct !== 'string') {
    throw new Error('Jupiter returned an unusable quote — the token may have no routes.')
  }
  return {
    inputMint: String(raw.inputMint),
    outputMint: String(raw.outputMint),
    outAmount: raw.outAmount,
    priceImpactPct: raw.priceImpactPct,
    raw,
  }
}

export async function fetchJupiterTokenDecimals(mint: string): Promise<number> {
  const res = await fetch(`${JUPITER_TOKEN_URL}/${mint}`, { signal: AbortSignal.timeout(10_000) })
  if (!res.ok) return 9
  const json = (await res.json()) as { decimals?: number }
  return typeof json.decimals === 'number' ? json.decimals : 9
}

export async function fetchJupiterSwapTransaction({
  quote,
  userPublicKey,
}: {
  quote: JupiterQuote
  userPublicKey: Address
}): Promise<Transaction> {
  const res = await fetch(JUPITER_SWAP_URL, {
    body: JSON.stringify({
      quoteResponse: quote.raw,
      userPublicKey,
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
      prioritizationFeeLamports: 'auto',
    }),
    headers: { 'content-type': 'application/json' },
    method: 'POST',
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok) {
    throw new Error(`Jupiter swap build failed (${res.status})`)
  }
  const { swapTransaction } = (await res.json()) as { swapTransaction?: string }
  if (!swapTransaction) {
    throw new Error('Jupiter did not return a swap transaction.')
  }
  return getTransactionDecoder().decode(getBase64Encoder().encode(swapTransaction))
}
