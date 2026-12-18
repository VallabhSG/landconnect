import { useEffect, useState } from 'react'
import { Alert, FlatList, KeyboardAvoidingView, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { Stack, router, useLocalSearchParams } from 'expo-router'
import { useHeaderHeight } from 'expo-router/react-navigation'
import { Ionicons } from '@expo/vector-icons'
import { api, chatTitle, timeLabel, type Conversation, type Me, type Message } from '@/lib/api'
import { useSession } from '@/lib/session'
import { useCalls } from '@/lib/calls'
import { colors } from '@/components/ui'

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { user, setUser, socket } = useSession()
  const { startCall } = useCalls()
  const headerHeight = useHeaderHeight()
  const [convo, setConvo] = useState<Conversation | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [text, setText] = useState('')

  const add = (m: Message) => setMessages(list => (list.some(x => x.id === m.id) ? list : [...list, m]))

  useEffect(() => {
    api<Conversation>(`/conversations/${id}`).then(setConvo)
    api<Message[]>(`/conversations/${id}/messages`).then(setMessages)
  }, [id])

  useEffect(() => {
    const onMessage = (m: Message) => m.conversation === id && add(m)
    socket?.on('message:new', onMessage)
    return () => { socket?.off('message:new', onMessage) }
  }, [socket, id])

  if (!convo) return null
  const me = user!
  const title = chatTitle(convo, me.id)
  const other = convo.type === 'direct' ? convo.members.find(m => m.id !== me.id) : undefined
  const blocked = !!other && me.blocked.includes(other.id)
  const names = Object.fromEntries(convo.members.map(m => [m.id, m.name]))

  async function send() {
    const body = text.trim()
    if (!body) return
    setText('')
    try { add(await api<Message>(`/conversations/${id}/messages`, { body: { text: body } })) }
    catch (e: any) { setText(body); Alert.alert('Not sent', e.message) }
  }

  async function joinMeeting() {
    try {
      const { url, token } = await api(`/conversations/${id}/meeting`, { method: 'POST' })
      router.push({ pathname: '/call', params: { mode: 'meeting', kind: 'video', url, token, name: title } })
    } catch (e: any) { Alert.alert('Error', e.message) }
  }

  function toggleBlock() {
    const action = blocked ? 'Unblock' : 'Block'
    Alert.alert(`${action} ${other!.name}?`, blocked ? 'They will be able to message and call you again.' : 'They will not be able to message or call you.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: action, style: blocked ? 'default' : 'destructive', onPress: async () => {
          await api(`/users/${other!.id}/block`, { method: blocked ? 'DELETE' : 'POST' })
          setUser(await api<Me>('/me'))
        },
      },
    ])
  }

  const headerButton = (icon: any, label: string, onPress: () => void) => (
    <Pressable onPress={onPress} hitSlop={8} accessibilityLabel={label} style={{ paddingHorizontal: 10 }}>
      <Ionicons name={icon} size={22} color="#fff" />
    </Pressable>
  )

  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={headerHeight} style={{ flex: 1, backgroundColor: colors.chatBg }}>
      <Stack.Screen options={{
        title,
        headerRight: () => (
          <View style={{ flexDirection: 'row' }}>
            {convo.type === 'room'
              ? headerButton('videocam', 'Join meeting', joinMeeting)
              : <>
                  {headerButton('videocam', 'Video call', () => startCall(convo.id, 'video', title))}
                  {headerButton('call', 'Audio call', () => startCall(convo.id, 'audio', title))}
                  {headerButton('ellipsis-vertical', 'More', toggleBlock)}
                </>}
          </View>
        ),
      }} />

      {convo.listing && (
        <Pressable style={s.listing} onPress={() => router.push(`/listing/${convo.listing!.id}`)}>
          <Ionicons name="pricetag-outline" size={14} color={colors.teal} />
          <Text style={s.listingText} numberOfLines={1}>{convo.listing.title}</Text>
        </Pressable>
      )}
      {convo.type === 'room' && (
        <Pressable style={s.meeting} onPress={joinMeeting}>
          <Ionicons name="videocam" size={16} color="#fff" />
          <Text style={{ color: '#fff', fontWeight: '600' }}>Join meeting · {convo.members.length} members</Text>
        </Pressable>
      )}

      <FlatList
        data={[...messages].reverse()}
        inverted
        keyExtractor={m => m.id}
        contentContainerStyle={{ padding: 10 }}
        renderItem={({ item: m }) => {
          const mine = m.sender === me.id
          return (
            <View style={[s.bubble, mine ? s.mine : s.theirs]}>
              {convo.type === 'room' && !mine && <Text style={s.sender}>{names[m.sender] ?? 'Member'}</Text>}
              <Text style={s.text}>{m.text}</Text>
              <Text style={s.time}>{timeLabel(m.createdAt)}</Text>
            </View>
          )
        }}
      />

      {blocked ? (
        <Pressable style={s.blocked} onPress={toggleBlock}><Text style={{ color: colors.muted }}>You blocked {other!.name}. Tap to unblock.</Text></Pressable>
      ) : (
        <View style={s.composer}>
          <TextInput style={s.input} value={text} onChangeText={setText} placeholder="Message" placeholderTextColor={colors.muted} multiline />
          <Pressable style={s.send} onPress={send} accessibilityLabel="Send">
            <Ionicons name="send" size={20} color="#fff" />
          </Pressable>
        </View>
      )}
    </KeyboardAvoidingView>
  )
}

const s = StyleSheet.create({
  listing: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#fff', paddingHorizontal: 14, paddingVertical: 8 },
  listingText: { color: colors.teal, fontWeight: '500', flex: 1 },
  meeting: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.teal, padding: 10 },
  bubble: { maxWidth: '80%', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, marginVertical: 3 },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.bubbleMine, borderTopRightRadius: 2 },
  theirs: { alignSelf: 'flex-start', backgroundColor: '#fff', borderTopLeftRadius: 2 },
  sender: { fontSize: 12, fontWeight: '600', color: colors.teal, marginBottom: 2 },
  text: { fontSize: 16, color: '#111' },
  time: { fontSize: 11, color: colors.muted, alignSelf: 'flex-end', marginTop: 2 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', padding: 8, gap: 8 },
  input: { flex: 1, backgroundColor: '#fff', borderRadius: 22, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontSize: 16, maxHeight: 120, color: '#111' },
  send: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center' },
  blocked: { padding: 16, alignItems: 'center', backgroundColor: '#fff' },
})
