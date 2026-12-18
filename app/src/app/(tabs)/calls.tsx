import { useCallback, useState } from 'react'
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { api, timeLabel, type CallLog } from '@/lib/api'
import { useSession } from '@/lib/session'
import { useCalls } from '@/lib/calls'
import { Avatar, Empty, colors } from '@/components/ui'

function duration(c: CallLog) {
  if (!c.answeredAt || !c.endedAt) return ''
  const sec = Math.round((+new Date(c.endedAt) - +new Date(c.answeredAt)) / 1000)
  return ` · ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
}

export default function Calls() {
  const { user } = useSession()
  const { startCall } = useCalls()
  const [calls, setCalls] = useState<CallLog[]>([])
  const [loading, setLoading] = useState(false)
  const load = useCallback(() => {
    setLoading(true)
    api<CallLog[]>('/calls').then(setCalls).finally(() => setLoading(false))
  }, [])
  useFocusEffect(load)

  return (
    <FlatList
      style={{ backgroundColor: '#fff' }}
      data={calls}
      keyExtractor={c => c.id}
      refreshing={loading}
      onRefresh={load}
      ListEmptyComponent={loading ? undefined : <Empty text="No calls yet. Calls you make and receive in-app show up here." />}
      renderItem={({ item: c }) => {
        const outgoing = c.caller.id === user!.id
        const other = outgoing ? c.callee : c.caller
        const failed = c.status === 'missed' || c.status === 'rejected'
        return (
          <View style={s.row}>
            <Avatar name={other.name} />
            <View style={s.body}>
              <Text style={[s.name, failed && !outgoing && { color: colors.danger }]}>{other.name}</Text>
              <View style={s.meta}>
                <Ionicons name={outgoing ? 'arrow-up' : 'arrow-down'} size={14} color={failed ? colors.danger : colors.accent}
                  style={{ transform: [{ rotate: '45deg' }] }} />
                <Text style={s.sub}>
                  {outgoing ? 'Outgoing' : 'Incoming'} {c.kind}{c.status === 'ended' ? duration(c) : ` · ${c.status === 'rejected' ? 'declined' : c.status}`} · {timeLabel(c.createdAt)}
                </Text>
              </View>
            </View>
            <Pressable onPress={() => startCall(c.conversation, c.kind, other.name)} hitSlop={12} accessibilityLabel={`Call ${other.name}`}>
              <Ionicons name={c.kind === 'video' ? 'videocam' : 'call'} size={22} color={colors.teal} />
            </Pressable>
          </View>
        )
      }}
    />
  )
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, gap: 14 },
  body: { flex: 1 },
  name: { fontSize: 16, fontWeight: '600', color: '#111' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  sub: { fontSize: 13, color: colors.muted },
})
