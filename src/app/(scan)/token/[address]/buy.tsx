import { useLocalSearchParams } from 'expo-router'
import { ActivityIndicator, Text } from 'react-native'

import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { SwapFeature } from '@/features/swap/swap-feature'
import { useTokenReport } from '@/features/token/data-access/use-token-report'
import { formatError } from '@/features/wallet/util/format-error'

export default function Buy() {
  const { address } = useLocalSearchParams<{ address: string }>()
  const report = useTokenReport(address ?? '')

  if (report.isLoading) {
    return (
      <ShellUiPage centered>
        <ActivityIndicator size="large" />
        <Text className="text-muted">Loading token…</Text>
      </ShellUiPage>
    )
  }

  if (report.isError || !report.data) {
    return (
      <ShellUiPage centered>
        <Text className="text-center text-base text-muted">{formatError(report.error)}</Text>
      </ShellUiPage>
    )
  }

  return <SwapFeature report={report.data} />
}
