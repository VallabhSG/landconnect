import { useEffect, useState } from 'react'
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { api, type Conversation, type PublicUser } from '@/lib/api'
import { useSession } from '@/lib/session'
import { Avatar, Button, Empty, Field, RoleBadge, colors } from '@/components/ui'

// A meeting room is a group chat with a shared video room. You can only invite people you already chat with.
export default function NewRoom() {
  const { user } = useSession()
  const [contacts, setContacts] = useState<PublicUser[]>([])
  const [picked, setPicked] = useState<string[]>([])
  const [title, setTitle] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api<Conversation[]>('/conversations').then(convos => {
      const people = new Map<string, PublicUser>()
      for (const c of convos) if (c.type === 'direct') for (const m of c.members) if (m.id !== user!.id) people.set(m.id, m)
      setContacts([...people.values()])
    })
  }, [])

  const toggle = (id: string) => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]))

  async function create() {
    setSaving(true)
    try {
      const room = await api<Conversation>('/rooms', { body: { title, memberIds: picked } })
      router.replace(`/chat/${room.id}`)
    } catch (e: any) { Alert.alert('Could not create room', e.message) } finally { setSaving(false) }
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#fff' }}>
      <View style={{ padding: 16, paddingBottom: 0 }}>
        <Field label="Room name" value={title} onChangeText={setTitle} placeholder="e.g. Site visit: Hosur farmland" />
        <Text style={s.label}>Invite ({picked.length} selected)</Text>
      </View>
      <FlatList
        data={contacts}
        keyExtractor={c => c.id}
        ListEmptyComponent={<Empty text="You can invite people you have chatted with. Start a chat from a listing first." />}
        renderItem={({ item: c }) => (
          <Pressable style={s.row} onPress={() => toggle(c.id)}>
            <Avatar name={c.name} size={40} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontSize: 16 }}>{c.name}</Text>
              <RoleBadge role={c.role} />
            </View>
            <Ionicons name={picked.includes(c.id) ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={picked.includes(c.id) ? colors.accent : colors.border} />
          </Pressable>
        )}
      />
      <View style={{ padding: 16 }}>
        <Button title="Create room" onPress={create} loading={saving} disabled={!title.trim() || picked.length === 0} />
      </View>
    </View>
  )
}

const s = StyleSheet.create({
  label: { fontSize: 13, color: colors.muted, fontWeight: '500', marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 10 },
})
