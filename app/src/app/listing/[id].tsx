import { useCallback, useState } from 'react'
import { Alert, Dimensions, Image, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { api, formatPrice, imageUrl, type Conversation, type Listing } from '@/lib/api'
import { useSession } from '@/lib/session'
import { useCalls } from '@/lib/calls'
import { MapView } from '@/components/map-view'
import { Avatar, Button, RoleBadge, colors } from '@/components/ui'

const width = Dimensions.get('window').width

export default function ListingDetail() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { user } = useSession()
  const { startCall } = useCalls()
  const [listing, setListing] = useState<Listing | null>(null)
  const [busy, setBusy] = useState(false)

  useFocusEffect(useCallback(() => { api<Listing>(`/listings/${id}`).then(setListing).catch(e => Alert.alert('Error', e.message)) }, [id]))
  if (!listing) return null

  const l = listing
  const [lng, lat] = l.location.coordinates
  const isOwner = l.owner.id === user!.id

  // Chat and calls both go through a private conversation; nobody's phone number is ever involved.
  async function contact(then: (c: Conversation) => void) {
    setBusy(true)
    try { then(await api<Conversation>(`/listings/${l.id}/contact`, { method: 'POST' })) }
    catch (e: any) { Alert.alert('Error', e.message) }
    finally { setBusy(false) }
  }

  async function update(body: object) {
    try { setListing(await api<Listing>(`/listings/${l.id}`, { method: 'PATCH', body })) } catch (e: any) { Alert.alert('Error', e.message) }
  }

  function remove() {
    Alert.alert('Delete listing?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => { await api(`/listings/${l.id}`, { method: 'DELETE' }); router.back() } },
    ])
  }

  return (
    <ScrollView style={{ backgroundColor: '#fff' }} contentContainerStyle={{ paddingBottom: 40 }}>
      <Stack.Screen options={{ title: l.title }} />
      {l.images.length > 0 ? (
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}>
          {l.images.map(img => <Image key={img} source={{ uri: imageUrl(img) }} style={{ width, height: 260 }} />)}
        </ScrollView>
      ) : (
        <View style={[s.noImage, { width }]}><Ionicons name="image-outline" size={48} color="#9AA5AC" /></View>
      )}

      <View style={s.section}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={s.price}>{formatPrice(l.price)}</Text>
          {l.status === 'sold' && <Text style={s.sold}>SOLD</Text>}
        </View>
        <Text style={s.title}>{l.title}</Text>
        {!!l.areaSqft && <Text style={s.meta}>{l.areaSqft.toLocaleString('en-IN')} sq ft</Text>}
        {!!l.address && <Text style={s.meta}><Ionicons name="location-outline" size={14} /> {l.address}</Text>}
        {!!l.description && <Text style={s.description}>{l.description}</Text>}
      </View>

      <MapView style={s.map} center={{ lat, lng }} markers={[{ id: l.id, lat, lng }]} />

      <View style={[s.section, s.owner]}>
        <Avatar name={l.owner.name} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ fontSize: 16, fontWeight: '600' }}>{l.owner.name}</Text>
          <RoleBadge role={l.owner.role} />
        </View>
      </View>

      {isOwner ? (
        <View style={s.actions}>
          <Button title="Edit listing" onPress={() => router.push({ pathname: '/listing/edit', params: { id: l.id } })} />
          <Button title={l.status === 'sold' ? 'Mark as available' : 'Mark as sold'} variant="outline" onPress={() => update({ status: l.status === 'sold' ? 'active' : 'sold' })} />
          <Button title="Delete" variant="danger" onPress={remove} />
        </View>
      ) : (
        <View style={s.actions}>
          <Text style={s.privacy}><Ionicons name="lock-closed" size={12} /> Phone numbers stay private. Chat and call inside LandConnect.</Text>
          <Button title="Chat" loading={busy} onPress={() => contact(c => router.push(`/chat/${c.id}`))} />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Button title="Audio call" variant="outline" style={{ flex: 1 }} disabled={busy} onPress={() => contact(c => startCall(c.id, 'audio', l.owner.name))} />
            <Button title="Video call" variant="outline" style={{ flex: 1 }} disabled={busy} onPress={() => contact(c => startCall(c.id, 'video', l.owner.name))} />
          </View>
        </View>
      )}
    </ScrollView>
  )
}

const s = StyleSheet.create({
  noImage: { height: 200, backgroundColor: '#F0F2F5', alignItems: 'center', justifyContent: 'center' },
  section: { padding: 16, gap: 4 },
  price: { fontSize: 26, fontWeight: '700', color: colors.green },
  sold: { color: colors.danger, fontWeight: '700' },
  title: { fontSize: 19, fontWeight: '600', color: '#111' },
  meta: { fontSize: 14, color: colors.muted },
  description: { fontSize: 15, color: '#333', lineHeight: 22, marginTop: 8 },
  map: { height: 200, marginHorizontal: 16, borderRadius: 12 },
  owner: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  actions: { paddingHorizontal: 16, gap: 12 },
  privacy: { fontSize: 12, color: colors.muted, textAlign: 'center' },
})
