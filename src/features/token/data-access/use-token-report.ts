import { useQuery } from '@tanstack/react-query'

import { fetchTokenReport } from '@/features/token/data-access/cg-api'

export function useTokenReport(address: string) {
  return useQuery({
    queryFn: () => fetchTokenReport(address),
    queryKey: ['token-report', address],
    staleTime: 30_000,
    retry: (failureCount, error) => {
      // Do not retry "token not found" style errors.
      if (error instanceof Error && /not found/i.test(error.message)) return false
      return failureCount < 2
    },
  })
}
