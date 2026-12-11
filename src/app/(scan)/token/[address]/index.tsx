import Ionicons from '@expo/vector-icons/Ionicons'
import { useLocalSearchParams } from 'expo-router'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'

import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { useTokenReport } from '@/features/token/data-access/use-token-report'
import { TokenReportView } from '@/features/token/ui/token-report'
import { formatError } from '@/features/wallet/util/format-error'

export default function TokenCheck() {
  const { address } = useLocalSearchParams<{ address: string }>()
  const report = useTokenReport(address ?? '')

  return (
    <ShellUiPage contentContainerClassName="gap-6 py-4">
      {report.isLoading ? (
        <View className="flex-1 items-center justify-center gap-3">
          <ActivityIndicator size="large" />
          <Text className="text-muted">Reading CoinGecko data for this token…</Text>
        </View>
      ) : null}

      {report.isError ? (
        <View className="flex-1 items-center justify-center gap-4">
          <Ionicons color="#EF4444" name="cloud-offline-outline" size={40} />
          <Text className="text-center text-base text-muted">{formatError(report.error)}</Text>
          <Pressable
            className="rounded-xl bg-primary px-5 py-3 active:opacity-80"
            onPress={() => void report.refetch()}
          >
            <Text className="font-semibold text-primary-foreground">Try again</Text>
          </Pressable>
        </View>
      ) : null}

      {report.data ? <TokenReportView report={report.data} /> : null}
    </ShellUiPage>
  )
}
