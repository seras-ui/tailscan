import { Link } from 'expo-router'
import { Text, View } from 'react-native'

export function CoinGeckoAttribution() {
  return (
    <View className="items-center pt-2">
      <Link href="https://www.coingecko.com/en/api" target="_blank">
        <Text className="text-xs text-muted">Market data by CoinGecko API</Text>
      </Link>
    </View>
  )
}
