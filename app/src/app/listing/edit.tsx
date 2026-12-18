import { useEffect, useState } from 'react'
import { Alert, Image, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import * as ImagePicker from 'expo-image-picker'
import * as Location from 'expo-location'
import { Ionicons } from '@expo/vector-icons'
import { api, imageUrl, uploadImage, type Listing } from '@/lib/api'
import { MapView } from '@/components/map-view'
import { Button, Field, colors } from '@/components/ui'

type Point = { lat: number, lng: number }

export default function EditListing() {
  const { id } = useLocalSearchParams<{ id?: string }>()
  const [form, setForm] = useState({ title: '', price: '', areaSqft: '', address: '', description: '' })
  const [images, setImages] = useState<string[]>([])
  const [mapCenter, setMapCenter] = useState<Point | undefined>() // where the map opens
  const [point, setPoint] = useState<Point | undefined>() // the picked location
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const set = (k: keyof typeof form) => (v: string) => setForm(f => ({ ...f, [k]: v }))

  useEffect(() => {
    if (!id) { locateMe(); return }
    api<Listing>(`/listings/${id}`).then(l => {
      setForm({ title: l.title, price: String(l.price), areaSqft: l.areaSqft ? String(l.areaSqft) : '', address: l.address, description: l.description })
      setImages(l.images)
      const p = { lat: l.location.coordinates[1], lng: l.location.coordinates[0] }
      setMapCenter(p)
      setPoint(p)
    })
  }, [id])

  // Runs quietly when a new listing opens; only the button reports failures (location off, no fix).
  async function locateMe(fromButton = false) {
    try {
      const { granted } = await Location.requestForegroundPermissionsAsync()
      if (!granted) throw new Error('permission')
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
      const p = { lat: coords.latitude, lng: coords.longitude }
      setMapCenter(p)
      setPoint(p)
    } catch {
      if (fromButton) Alert.alert('Location unavailable', 'Turn on location for LandConnect, or tap the map to place the pin.')
    }
  }

  async function addPhotos() {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 8 - images.length, quality: 0.6 })
    if (res.canceled) return
    setUploading(true)
    try {
      for (const asset of res.assets) {
        const imageId = await uploadImage(asset.uri, asset.mimeType ?? 'image/jpeg')
        setImages(list => [...list, imageId])
      }
    } catch (e: any) { Alert.alert('Upload failed', e.message) } finally { setUploading(false) }
  }

  async function save() {
    if (!point) return Alert.alert('Location needed', 'Tap the map to pin where the land is.')
    const body = {
      title: form.title, description: form.description, address: form.address,
      price: Number(form.price), ...(form.areaSqft && { areaSqft: Number(form.areaSqft) }),
      lat: point.lat, lng: point.lng, images,
    }
    setSaving(true)
    try {
      const saved = await api<Listing>(id ? `/listings/${id}` : '/listings', { method: id ? 'PATCH' : 'POST', body })
      id ? router.back() : router.replace(`/listing/${saved.id}`)
    } catch (e: any) { Alert.alert('Could not save', e.message) } finally { setSaving(false) }
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: '#fff' }} keyboardVerticalOffset={100}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        <Text style={s.label}>Photos ({images.length}/8)</Text>
        <ScrollView horizontal style={{ marginBottom: 16 }} contentContainerStyle={{ gap: 8 }}>
          {images.map(img => (
            <View key={img}>
              <Image source={{ uri: imageUrl(img) }} style={s.thumb} />
              <Pressable style={s.remove} onPress={() => setImages(list => list.filter(i => i !== img))} hitSlop={8}>
                <Ionicons name="close" size={14} color="#fff" />
              </Pressable>
            </View>
          ))}
          {images.length < 8 && (
            <Pressable style={[s.thumb, s.add]} onPress={addPhotos} disabled={uploading}>
              <Ionicons name={uploading ? 'hourglass-outline' : 'add'} size={28} color={colors.teal} />
            </Pressable>
          )}
        </ScrollView>

        <Field label="Title" value={form.title} onChangeText={set('title')} placeholder="e.g. 2 acre farmland near Hosur" />
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}><Field label="Price (₹)" value={form.price} onChangeText={set('price')} keyboardType="number-pad" /></View>
          <View style={{ flex: 1 }}><Field label="Area (sq ft)" value={form.areaSqft} onChangeText={set('areaSqft')} keyboardType="number-pad" /></View>
        </View>
        <Field label="Address / locality" value={form.address} onChangeText={set('address')} />
        <Field label="Description" value={form.description} onChangeText={set('description')} multiline />

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={s.label}>Location {point ? '✓' : '(tap the map)'}</Text>
          <Pressable onPress={() => locateMe(true)} hitSlop={8}><Text style={s.link}>Use my location</Text></Pressable>
        </View>
        <MapView style={s.map} center={mapCenter} onPick={setPoint} />

        <Button title={id ? 'Save changes' : 'Publish listing'} onPress={save} loading={saving} disabled={uploading} style={{ marginTop: 20 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const s = StyleSheet.create({
  label: { fontSize: 13, color: colors.muted, marginBottom: 8, fontWeight: '500' },
  thumb: { width: 84, height: 84, borderRadius: 10, backgroundColor: '#F0F2F5' },
  add: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: colors.border, borderStyle: 'dashed' },
  remove: { position: 'absolute', top: 4, right: 4, backgroundColor: '#0009', borderRadius: 10, padding: 3 },
  link: { color: colors.teal, fontWeight: '600', marginBottom: 8 },
  map: { height: 240, borderRadius: 12 },
})
