import { useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native'
import { router, useNavigation } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { api, shortPrice, type Listing } from '@/lib/api'
import { useSession } from '@/lib/session'
import { ListingCard } from '@/components/listing-card'
import { MapView } from '@/components/map-view'
import { Empty, colors } from '@/components/ui'

export default function Community() {
  const { user } = useSession()
  const navigation = useNavigation()
  const [listings, setListings] = useState<Listing[]>([])
  const [q, setQ] = useState('')
  const [showMap, setShowMap] = useState(false)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async (query = q) => {
    setLoading(true)
    try { setListings(await api(`/listings${query ? `?q=${encodeURIComponent(query)}` : ''}`)) } finally { setLoading(false) }
  }, [q])

  // Load on mount and on every return to this tab. Not useFocusEffect: it doesn't fire for the first tab
  // when Stack.Protected swaps the login screen for the tabs.
  useEffect(() => { load(); return navigation.addListener('focus', () => load()) }, [])

  useLayoutEffect(() => navigation.setOptions({
    headerRight: () => (
      <Pressable onPress={() => setShowMap(m => !m)} style={{ paddingHorizontal: 16 }} accessibilityLabel={showMap ? 'Show list' : 'Show map'}>
        <Ionicons name={showMap ? 'list' : 'map'} size={22} color="#fff" />
      </Pressable>
    ),
  }), [showMap])

  const canList = user?.role === 'seller' || user?.role === 'broker'

  return (
    <View style={{ flex: 1, backgroundColor: '#F0F2F5' }}>
      <View style={s.searchBar}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <TextInput
          style={s.search} placeholder="Search land by title" placeholderTextColor={colors.muted}
          value={q} onChangeText={setQ} onSubmitEditing={() => load()} returnKeyType="search"
        />
      </View>

      {showMap ? (
        <MapView
          style={{ flex: 1 }}
          markers={listings.map(l => ({ id: l.id, lat: l.location.coordinates[1], lng: l.location.coordinates[0], label: shortPrice(l.price) }))}
          onMarkerPress={id => router.push(`/listing/${id}`)}
        />
      ) : (
        <FlatList
          data={listings}
          keyExtractor={l => l.id}
          renderItem={({ item }) => <ListingCard listing={item} />}
          refreshing={loading}
          onRefresh={() => load()}
          contentContainerStyle={{ paddingBottom: 96 }}
          ListEmptyComponent={loading ? undefined : <Empty text={canList ? 'No land listed yet. Tap + to add the first listing.' : 'No land listed yet. Check back soon.'} />}
        />
      )}

      {canList && (
        <Pressable style={s.fab} onPress={() => router.push('/listing/edit')} accessibilityLabel="Add listing">
          <Ionicons name="add" size={30} color="#fff" />
        </Pressable>
      )}
    </View>
  )
}

const s = StyleSheet.create({
  searchBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', margin: 12, marginBottom: 0, borderRadius: 24, paddingHorizontal: 14, gap: 8 },
  search: { flex: 1, height: 42, fontSize: 15, color: '#111' },
  fab: { position: 'absolute', right: 20, bottom: 24, width: 58, height: 58, borderRadius: 18, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', elevation: 4, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } },
})
