import { useCallback, useState } from 'react'
import { Alert, ScrollView, StyleSheet, Switch, Text, View } from 'react-native'
import { router, useFocusEffect } from 'expo-router'
import { api, type Listing, type Me } from '@/lib/api'
import { useSession } from '@/lib/session'
import { ListingCard } from '@/components/listing-card'
import { Avatar, Button, RoleBadge, colors } from '@/components/ui'

export default function Profile() {
  const { user, setUser, signOut } = useSession()
  const [mine, setMine] = useState<Listing[]>([])
  const canList = user!.role === 'seller' || user!.role === 'broker'

  useFocusEffect(useCallback(() => { if (canList) api<Listing[]>('/listings/mine').then(setMine) }, [canList]))

  async function toggleCalls(acceptCalls: boolean) {
    try { setUser(await api<Me>('/me', { method: 'PATCH', body: { acceptCalls } })) } catch (e: any) { Alert.alert('Error', e.message) }
  }

  return (
    <ScrollView style={{ backgroundColor: '#F0F2F5' }} contentContainerStyle={{ paddingBottom: 40 }}>
      <View style={s.card}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Avatar name={user!.name} size={64} />
          <View style={{ gap: 4 }}>
            <Text style={s.name}>{user!.name}</Text>
            <RoleBadge role={user!.role} />
          </View>
        </View>
        <Text style={s.private}>{user!.email}{user!.phone ? ` · ${user!.phone}` : ''}</Text>
        <Text style={s.hint}>Only you can see your email and phone. Others see your name and role.</Text>
      </View>

      <View style={s.card}>
        <Text style={s.section}>Privacy</Text>
        <View style={s.setting}>
          <View style={{ flex: 1 }}>
            <Text style={s.settingTitle}>Accept calls</Text>
            <Text style={s.hint}>When off, nobody can call you. Chat still works.</Text>
          </View>
          <Switch value={user!.acceptCalls} onValueChange={toggleCalls} trackColor={{ true: colors.accent }} />
        </View>
        <Text style={s.hint}>{user!.blocked.length} blocked {user!.blocked.length === 1 ? 'user' : 'users'}. Block or unblock someone from their chat.</Text>
      </View>

      {canList && (
        <View style={{ marginTop: 8 }}>
          <View style={[s.card, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
            <Text style={s.section}>My listings ({mine.length})</Text>
            <Button title="Add listing" onPress={() => router.push('/listing/edit')} style={{ height: 38 }} />
          </View>
          {mine.map(l => <ListingCard key={l.id} listing={l} />)}
        </View>
      )}

      <View style={{ padding: 16, gap: 12, marginTop: 8 }}>
        <Button title="New meeting room" variant="outline" onPress={() => router.push('/room/new')} />
        <Button title="Log out" variant="danger" onPress={signOut} />
      </View>
    </ScrollView>
  )
}

const s = StyleSheet.create({
  card: { backgroundColor: '#fff', padding: 16, marginTop: 8, gap: 8 },
  name: { fontSize: 20, fontWeight: '600', color: '#111' },
  private: { fontSize: 14, color: '#333', marginTop: 6 },
  hint: { fontSize: 12, color: colors.muted },
  section: { fontSize: 14, fontWeight: '700', color: colors.teal },
  setting: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  settingTitle: { fontSize: 16, color: '#111' },
})
