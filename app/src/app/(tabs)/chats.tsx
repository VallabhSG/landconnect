import { useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import { router, useFocusEffect, useNavigation } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { api, chatTitle, timeLabel, type Conversation } from '@/lib/api'
import { useSession } from '@/lib/session'
import { Avatar, Empty, colors } from '@/components/ui'

export default function Chats() {
  const { user, socket } = useSession()
  const navigation = useNavigation()
  const [convos, setConvos] = useState<Conversation[]>([])
  const load = useCallback(() => { api<Conversation[]>('/conversations').then(setConvos) }, [])

  useFocusEffect(load)
  useEffect(() => {
    socket?.on('message:new', load)
    return () => { socket?.off('message:new', load) }
  }, [socket])

  useLayoutEffect(() => navigation.setOptions({
    headerRight: () => (
      <Pressable onPress={() => router.push('/room/new')} style={{ paddingHorizontal: 16 }} accessibilityLabel="New meeting room">
        <Ionicons name="people" size={22} color="#fff" />
      </Pressable>
    ),
  }), [])

  return (
    <FlatList
      style={{ backgroundColor: '#fff' }}
      data={convos}
      keyExtractor={c => c.id}
      ListEmptyComponent={<Empty text="No chats yet. Open a listing and tap Chat to talk to its seller or broker." />}
      renderItem={({ item: c }) => {
        const title = chatTitle(c, user!.id)
        return (
          <Pressable onPress={() => router.push(`/chat/${c.id}`)} style={({ pressed }) => [s.row, pressed && { backgroundColor: '#F5F6F6' }]}>
            {c.type === 'room'
              ? <View style={s.roomIcon}><Ionicons name="people" size={22} color="#fff" /></View>
              : <Avatar name={title} />}
            <View style={s.body}>
              <View style={s.line}>
                <Text style={s.title} numberOfLines={1}>{title}</Text>
                <Text style={s.time}>{timeLabel(c.lastMessage?.at ?? c.updatedAt)}</Text>
              </View>
              <Text style={s.preview} numberOfLines={1}>
                {c.lastMessage?.text ?? (c.listing ? `About: ${c.listing.title}` : c.type === 'room' ? 'Meeting room' : 'Say hello')}
              </Text>
            </View>
          </Pressable>
        )
      }}
    />
  )
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, gap: 14 },
  roomIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, paddingBottom: 12 },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 16, fontWeight: '600', color: '#111', flex: 1, marginRight: 8 },
  time: { fontSize: 12, color: colors.muted },
  preview: { fontSize: 14, color: colors.muted, marginTop: 2 },
})
