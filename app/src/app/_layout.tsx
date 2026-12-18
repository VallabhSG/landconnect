import { ActivityIndicator, Text, View } from 'react-native'
import { Stack } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { registerGlobals } from '@livekit/react-native'
import { SessionProvider, useSession } from '@/lib/session'
import { CallProvider } from '@/lib/calls'
import { Button, colors } from '@/components/ui'

registerGlobals() // WebRTC globals for LiveKit; must run before any call screen mounts

export default function RootLayout() {
  return (
    <SessionProvider>
      <StatusBar style="light" />
      <Gate />
    </SessionProvider>
  )
}

function Gate() {
  const { status, user, retry } = useSession()
  const insets = useSafeAreaInsets()

  if (status !== 'ready') return (
    <View style={{ flex: 1, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 32 }}>
      <Text style={{ color: '#fff', fontSize: 28, fontWeight: '700' }}>LandConnect</Text>
      {status === 'loading' ? <>
        <ActivityIndicator color="#fff" />
        <Text style={{ color: '#cfe9e5', textAlign: 'center' }}>Connecting… the free server can take up to a minute to wake up.</Text>
      </> : <>
        <Text style={{ color: '#cfe9e5', textAlign: 'center' }}>Can't reach the server. Check your connection.</Text>
        <Button title="Try again" onPress={retry} variant="outline" style={{ borderColor: '#fff' }} />
      </>}
    </View>
  )

  return (
    <CallProvider>
      {/* The app draws edge to edge, so keep screen content above the Android nav bar / iPhone home indicator.
          The tab bar and the call screen handle that inset themselves. */}
      <Stack screenOptions={{ headerStyle: { backgroundColor: colors.green }, headerTintColor: '#fff', headerTitleStyle: { fontWeight: '600' }, contentStyle: { paddingBottom: insets.bottom, backgroundColor: '#fff' } }}>
        <Stack.Protected guard={!user}>
          <Stack.Screen name="login" options={{ headerShown: false }} />
          <Stack.Screen name="register" options={{ title: 'Create account' }} />
        </Stack.Protected>
        <Stack.Protected guard={!!user}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false, contentStyle: {} }} />
          <Stack.Screen name="listing/[id]" options={{ title: '' }} />
          <Stack.Screen name="listing/edit" options={{ title: 'Listing' }} />
          <Stack.Screen name="chat/[id]" options={{ title: '' }} />
          <Stack.Screen name="room/new" options={{ title: 'New meeting room' }} />
          <Stack.Screen name="call" options={{ headerShown: false, presentation: 'fullScreenModal', gestureEnabled: false, contentStyle: {} }} />
        </Stack.Protected>
      </Stack>
    </CallProvider>
  )
}
