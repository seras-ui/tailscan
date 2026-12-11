import Ionicons from '@expo/vector-icons/Ionicons'
import { isAddress } from '@solana/kit'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, Text, TextInput, View } from 'react-native'

import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { useTheme } from '@/features/shell/data-access/use-theme'
import { CoinGeckoAttribution } from '@/features/token/ui/coingecko-attribution'

export function ScanFeature() {
  const router = useRouter()
  const { tintColor } = useTheme()
  const [permission, requestPermission] = useCameraPermissions()
  const [paused, setPaused] = useState(false)
  const [pasted, setPasted] = useState('')
  const [hint, setHint] = useState<string | null>(null)

  const pastedAddress = pasted.trim()
  const canCheck = isAddress(pastedAddress)

  function checkAddress(address: string) {
    if (!isAddress(address)) {
      setHint('That does not look like a Solana address.')
      return
    }
    setHint(null)
    setPaused(true)
    router.push(`/token/${address}`)
  }

  return (
    <ShellUiPage contentContainerClassName="gap-8 py-4">
      <View className="gap-2">
        <Text className="text-2xl font-bold text-foreground">Scan before you buy</Text>
        <Text className="text-base text-muted">
          Point your camera at any Solana token QR code and get a plain-language safety check before you spend a
          single lamport.
        </Text>
      </View>

      <View className="overflow-hidden rounded-3xl border border-border bg-black" style={{ height: 320 }}>
        {permission?.granted ? (
          <CameraView
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            className="flex-1"
            onBarcodeScanned={
              paused
                ? undefined
                : ({ data }) => {
                    if (isAddress(data)) {
                      setPaused(true)
                      router.push(`/token/${data}`)
                    } else {
                      setHint('Scanned a QR code, but it is not a Solana address.')
                    }
                  }
            }
          >
            <View className="flex-1 items-center justify-center">
              <View className="h-48 w-48 rounded-2xl border-2 border-white/70" />
            </View>
            {paused ? (
              <View className="absolute inset-0 items-center justify-center bg-black/60">
                <Text className="text-base font-semibold text-white">Opening token…</Text>
              </View>
            ) : null}
          </CameraView>
        ) : (
          <View className="flex-1 items-center justify-center gap-4 px-8">
            <Ionicons color="#9CA3AF" name="camera-outline" size={40} />
            <Text className="text-center text-base text-muted">
              Camera access lets TailScan read token QR codes. Nothing leaves your phone except the token address.
            </Text>
            <Pressable
              className="rounded-xl bg-primary px-5 py-3 active:opacity-80"
              onPress={() => void requestPermission()}
            >
              <Text className="font-semibold text-primary-foreground">Enable camera</Text>
            </Pressable>
          </View>
        )}
      </View>

      {hint ? (
        <View className="flex-row items-center gap-2 rounded-xl bg-amber-500/10 px-3 py-2">
          <Ionicons color="#F59E0B" name="warning-outline" size={16} />
          <Text className="flex-1 text-sm text-amber-600 dark:text-amber-400">{hint}</Text>
        </View>
      ) : null}

      <View className="gap-3">
        <Text className="text-sm font-semibold uppercase tracking-wide text-muted">Or paste an address</Text>
        <TextInput
          autoCapitalize="none"
          autoCorrect={false}
          className="rounded-xl border border-border bg-background px-4 py-3 font-mono text-sm text-foreground"
          onChangeText={setPasted}
          placeholder="So11… / mint address"
          placeholderTextColor="#9CA3AF"
          value={pasted}
        />
        <Pressable
          className={`rounded-xl px-5 py-3 ${canCheck ? 'bg-primary active:opacity-80' : 'bg-muted/40'}`}
          disabled={!canCheck}
          onPress={() => checkAddress(pastedAddress)}
        >
          <Text className={`text-center font-semibold ${canCheck ? 'text-primary-foreground' : 'text-muted'}`}>
            Check this token
          </Text>
        </Pressable>
      </View>

      <View className="gap-3 rounded-2xl border border-border p-4">
        <Text className="text-sm font-semibold text-foreground">What you get in ~2 seconds</Text>
        {[
          ['shield-checkmark-outline', 'Mint & freeze authority — can supply be inflated or balances frozen?'],
          ['people-outline', 'Holder concentration — do a few wallets control the supply?'],
          ['water-outline', 'Pool liquidity, pool age, and recent buy vs sell pressure.'],
        ].map(([icon, text]) => (
          <View className="flex-row items-start gap-3" key={text}>
            <Ionicons color={tintColor} name={icon as never} size={18} />
            <Text className="flex-1 text-sm leading-5 text-muted">{text}</Text>
          </View>
        ))}
      </View>

      <CoinGeckoAttribution />
    </ShellUiPage>
  )
}
