import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Alert, BackHandler, Pressable, StyleSheet, Text, Vibration, View } from 'react-native'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useAudioPlayer } from 'expo-audio'
import { useSession } from './session'
import type { PublicUser } from './api'
import { Avatar, colors } from '@/components/ui'

type Kind = 'audio' | 'video'
type Incoming = { callId: string, kind: Kind, conversationId: string, from: PublicUser }
type Calls = { startCall: (conversationId: string, kind: Kind, peerName: string) => Promise<void> }

const CallsContext = createContext<Calls>(null!)
export const useCalls = () => useContext(CallsContext)

// Opens the in-call screen. LiveKit url + token come from our server, which only issues them to the two participants.
const openCallScreen = (params: Record<string, string>) => router.push({ pathname: '/call', params: { mode: 'call', ...params } })

export function CallProvider({ children }: { children: ReactNode }) {
  const { socket } = useSession()
  const [incoming, setIncoming] = useState<Incoming | null>(null)

  useEffect(() => {
    if (!socket) return
    const onIncoming = (call: Incoming) => setIncoming(call)
    // Caller hung up, it timed out, or another of my devices answered: stop ringing.
    const stopRinging = ({ callId }: { callId: string }) => setIncoming(cur => (cur?.callId === callId ? null : cur))
    socket.on('call:incoming', onIncoming)
    socket.on('call:ended', stopRinging)
    socket.on('call:accepted', stopRinging)
    return () => {
      socket.off('call:incoming', onIncoming)
      socket.off('call:ended', stopRinging)
      socket.off('call:accepted', stopRinging)
    }
  }, [socket])

  // Ring + vibrate while the overlay is up. The ringtone follows the phone's silent switch, like a normal call app.
  const ringtone = useAudioPlayer(require('../../assets/ringtone.wav'))
  useEffect(() => {
    if (!incoming) return
    ringtone.loop = true
    ringtone.seekTo(0)
    ringtone.play()
    Vibration.vibrate([0, 800, 1200], true)
    const back = BackHandler.addEventListener('hardwareBackPress', () => true) // like a phone: answer or decline
    return () => { ringtone.pause(); Vibration.cancel(); back.remove() }
  }, [incoming])

  async function send(event: string, data: object) {
    try {
      const res = await socket!.timeout(10_000).emitWithAck(event, data)
      if (res.error) Alert.alert('Call', res.error)
      return res.error ? null : res
    } catch {
      Alert.alert('Call', 'Could not reach the server. Check your connection.')
      return null
    }
  }

  async function startCall(conversationId: string, kind: Kind, peerName: string) {
    const res = await send('call:invite', { conversationId, kind })
    if (res) openCallScreen({ callId: res.callId, kind, url: res.url, token: res.token, name: peerName, outgoing: '1' })
  }

  async function accept() {
    const call = incoming!
    setIncoming(null)
    const res = await send('call:accept', { callId: call.callId })
    if (res) openCallScreen({ callId: call.callId, kind: call.kind, url: res.url, token: res.token, name: call.from.name })
  }

  function reject() {
    socket?.emit('call:reject', { callId: incoming!.callId })
    setIncoming(null)
  }

  return (
    <CallsContext.Provider value={{ startCall }}>
      {children}
      {/* A plain overlay, not a <Modal>: on iOS a closing Modal races the native call screen opening on accept. */}
      {incoming && (
        <View style={[StyleSheet.absoluteFill, s.screen]}>
          <Text style={s.label}>Incoming {incoming.kind} call</Text>
          <View style={{ alignItems: 'center', gap: 14 }}>
            <Avatar name={incoming.from.name} size={120} />
            <Text style={s.name}>{incoming.from.name}</Text>
            <Text style={s.role}>{incoming.from.role} · LandConnect</Text>
          </View>
          <View style={s.actions}>
            <RoundButton icon="call" color={colors.danger} label="Decline" rotate onPress={reject} />
            <RoundButton icon={incoming.kind === 'video' ? 'videocam' : 'call'} color={colors.accent} label="Accept" onPress={accept} />
          </View>
        </View>
      )}
    </CallsContext.Provider>
  )
}

export function RoundButton({ icon, color, label, onPress, rotate }: { icon: any, color: string, label?: string, onPress: () => void, rotate?: boolean }) {
  return (
    <View style={{ alignItems: 'center', gap: 8 }}>
      <Pressable onPress={onPress} accessibilityLabel={label} style={({ pressed }) => [s.round, { backgroundColor: color, opacity: pressed ? 0.8 : 1 }]}>
        <Ionicons name={icon} size={30} color="#fff" style={rotate && { transform: [{ rotate: '135deg' }] }} />
      </Pressable>
      {label && <Text style={{ color: '#fff' }}>{label}</Text>}
    </View>
  )
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.green, justifyContent: 'space-between', alignItems: 'center', paddingTop: 100, paddingBottom: 80 },
  label: { color: '#cfe9e5', fontSize: 16, textTransform: 'capitalize' },
  name: { color: '#fff', fontSize: 30, fontWeight: '600' },
  role: { color: '#cfe9e5', fontSize: 15, textTransform: 'capitalize' },
  actions: { flexDirection: 'row', gap: 90 },
  round: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
})
