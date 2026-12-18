import { useState } from 'react'
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSession } from '@/lib/session'
import type { Role } from '@/lib/api'
import { Button, Field, colors } from '@/components/ui'

const roles: { role: Role, about: string }[] = [
  { role: 'buyer', about: 'Browse land, chat and call sellers' },
  { role: 'seller', about: 'List and manage your own land' },
  { role: 'broker', about: 'List land for clients and deal with buyers' },
]

export default function Register() {
  const { signIn } = useSession()
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', role: 'buyer' as Role })
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof form) => (v: string) => setForm(f => ({ ...f, [k]: v }))

  async function submit() {
    setBusy(true)
    try {
      await signIn('/auth/register', { ...form, phone: form.phone || undefined })
    } catch (e: any) { Alert.alert('Could not create account', e.message) } finally { setBusy(false) }
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: '#fff' }} keyboardVerticalOffset={100}>
      <ScrollView contentContainerStyle={{ padding: 24 }} keyboardShouldPersistTaps="handled">
        <Text style={s.label}>I am a</Text>
        <View style={{ gap: 8, marginBottom: 18 }}>
          {roles.map(r => (
            <Pressable key={r.role} onPress={() => set('role')(r.role)} style={[s.role, form.role === r.role && s.roleOn]}>
              <Text style={[s.roleName, form.role === r.role && { color: colors.green }]}>{r.role}</Text>
              <Text style={s.roleAbout}>{r.about}</Text>
            </Pressable>
          ))}
        </View>
        <Field label="Full name" value={form.name} onChangeText={set('name')} autoComplete="name" />
        <Field label="Email" value={form.email} onChangeText={set('email')} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        <Field label="Phone (optional)" value={form.phone} onChangeText={set('phone')} keyboardType="phone-pad"
          hint="Private. It is never shown to other users; all contact happens in-app." />
        <Field label="Password" value={form.password} onChangeText={set('password')} secureTextEntry hint="At least 8 characters" autoComplete="new-password" />
        <Button title="Create account" onPress={submit} loading={busy} style={{ marginTop: 8 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const s = StyleSheet.create({
  label: { fontSize: 13, color: colors.muted, marginBottom: 8, fontWeight: '500' },
  role: { borderWidth: 1.5, borderColor: colors.border, borderRadius: 12, padding: 14 },
  roleOn: { borderColor: colors.accent, backgroundColor: '#F0FBF4' },
  roleName: { fontSize: 16, fontWeight: '600', textTransform: 'capitalize', color: '#111' },
  roleAbout: { fontSize: 13, color: colors.muted, marginTop: 2 },
})
