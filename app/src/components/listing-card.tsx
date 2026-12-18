import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { formatPrice, imageUrl, type Listing } from '@/lib/api'
import { RoleBadge, colors } from './ui'

export function ListingCard({ listing: l }: { listing: Listing }) {
  return (
    <Pressable onPress={() => router.push(`/listing/${l.id}`)} style={({ pressed }) => [s.card, pressed && { opacity: 0.85 }]}>
      {l.images[0]
        ? <Image source={{ uri: imageUrl(l.images[0]) }} style={s.image} />
        : <View style={[s.image, s.noImage]}><Ionicons name="image-outline" size={40} color="#9AA5AC" /></View>}
      <View style={s.body}>
        <View style={s.row}>
          <Text style={s.price}>{formatPrice(l.price)}</Text>
          {l.status === 'sold' && <Text style={s.sold}>SOLD</Text>}
        </View>
        <Text style={s.title} numberOfLines={1}>{l.title}</Text>
        <Text style={s.meta} numberOfLines={1}>
          {[l.areaSqft && `${l.areaSqft.toLocaleString('en-IN')} sq ft`, l.address].filter(Boolean).join(' · ')}
        </Text>
        <View style={[s.row, { marginTop: 6 }]}>
          <Text style={s.owner}>{l.owner.name}</Text>
          <RoleBadge role={l.owner.role} />
        </View>
      </View>
    </Pressable>
  )
}

const s = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 14, overflow: 'hidden', marginHorizontal: 12, marginTop: 12, elevation: 2, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  image: { width: '100%', height: 170, backgroundColor: '#F0F2F5' },
  noImage: { alignItems: 'center', justifyContent: 'center' },
  body: { padding: 12, gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  price: { fontSize: 19, fontWeight: '700', color: colors.green },
  sold: { color: colors.danger, fontWeight: '700', fontSize: 12 },
  title: { fontSize: 16, fontWeight: '600', color: '#111' },
  meta: { fontSize: 13, color: colors.muted },
  owner: { fontSize: 13, color: '#333' },
})
