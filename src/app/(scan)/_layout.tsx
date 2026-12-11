import { Stack } from 'expo-router/stack'

import { ClusterUiSelect } from '@/features/cluster/ui/cluster-ui-select'
import { useTheme } from '@/features/shell/data-access/use-theme'
import { ShellUiHeaderTitle } from '@/features/shell/ui/shell-ui-page-header'

export default function ScanLayout() {
  const { foregroundColor, navigationHeaderOptions, tintColor } = useTheme()

  return (
    <Stack
      screenOptions={{
        gestureEnabled: true,
        ...navigationHeaderOptions,
      }}
    >
      <Stack.Screen
        name="index"
        options={{
          headerRight: () => <ClusterUiSelect contentWidth={280} triggerClassName="min-w-36 rounded-xl px-3 py-2" />,
          headerTitle: () => (
            <ShellUiHeaderTitle foregroundColor={foregroundColor} icon="scan-outline" tintColor={tintColor} title="TailScan" />
          ),
          title: 'TailScan',
        }}
      />
      <Stack.Screen
        name="token/[address]/index"
        options={{
          headerTitle: () => (
            <ShellUiHeaderTitle foregroundColor={foregroundColor} icon="shield-checkmark-outline" tintColor={tintColor} title="Token check" />
          ),
          title: 'Token check',
        }}
      />
      <Stack.Screen
        name="token/[address]/buy"
        options={{
          headerTitle: () => (
            <ShellUiHeaderTitle foregroundColor={foregroundColor} icon="swap-horizontal-outline" tintColor={tintColor} title="Buy" />
          ),
          title: 'Buy',
        }}
      />
    </Stack>
  )
}
