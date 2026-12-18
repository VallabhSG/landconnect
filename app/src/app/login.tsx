import { useState } from 'react'
import { Alert, KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Link } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useSession } from '@/lib/session'
import { Button, Field, colors } from '@/components/ui'

export default function Login() {
  const { signIn } = useSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    setBusy(true)
    try { await signIn('/auth/login', { email, password }) } catch (e: any) { Alert.alert('Login failed', e.message) } finally { setBusy(false) }
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#fff' }}>
      <SafeAreaView edges={['top']} style={s.hero}>
        <Text style={s.title}>LandConnect</Text>
        <Text style={s.tagline}>Buy, sell and broker land. Chat and call in-app, without sharing your number.</Text>
      </SafeAreaView>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 24 }} keyboardShouldPersistTaps="handled">
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
          <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
          <Button title="Log in" onPress={submit} loading={busy} style={{ marginTop: 8 }} />
          <Link href="/register" style={s.link}>New here? Create an account</Link>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  )
}

const s = StyleSheet.create({
  hero: { backgroundColor: colors.green, paddingHorizontal: 24, paddingBottom: 32, paddingTop: 48, gap: 8 },
  title: { color: '#fff', fontSize: 32, fontWeight: '700' },
  tagline: { color: '#cfe9e5', fontSize: 15, lineHeight: 21 },
  link: { color: colors.teal, textAlign: 'center', marginTop: 20, fontSize: 15, fontWeight: '500' },
})
