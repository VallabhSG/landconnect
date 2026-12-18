import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native'
import type { Role } from '@/lib/api'

// WhatsApp-inspired palette
export const colors = {
  green: '#075E54',
  teal: '#128C7E',
  accent: '#25D366',
  bubbleMine: '#DCF8C6',
  chatBg: '#ECE5DD',
  bg: '#FFFFFF',
  muted: '#667781',
  border: '#E9EDEF',
  danger: '#E53935',
}

const avatarColors = ['#128C7E', '#34B7F1', '#F57C00', '#7B1FA2', '#C2185B', '#388E3C']

export function Avatar({ name, size = 44 }: { name: string, size?: number }) {
  const initials = name.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase()
  const bg = avatarColors[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % avatarColors.length]
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontWeight: '600', fontSize: size * 0.38 }}>{initials}</Text>
    </View>
  )
}

export function RoleBadge({ role }: { role: Role }) {
  const bg = { buyer: '#E3F2FD', seller: '#E8F5E9', broker: '#FFF3E0' }[role]
  const fg = { buyer: '#1565C0', seller: '#2E7D32', broker: '#E65100' }[role]
  return <Text style={[s.badge, { backgroundColor: bg, color: fg }]}>{role}</Text>
}

export function Button({ title, onPress, variant = 'primary', loading, disabled, style }: {
  title: string, onPress: () => void, variant?: 'primary' | 'outline' | 'danger', loading?: boolean, disabled?: boolean, style?: ViewStyle
}) {
  const bg = variant === 'primary' ? colors.teal : variant === 'danger' ? colors.danger : 'transparent'
  const fg = variant === 'outline' ? colors.teal : '#fff'
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [s.button, { backgroundColor: bg, opacity: pressed || disabled ? 0.7 : 1 }, variant === 'outline' && s.outline, style]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[s.buttonText, { color: fg }]}>{title}</Text>}
    </Pressable>
  )
}

export function Field({ label, hint, ...props }: TextInputProps & { label: string, hint?: string }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput placeholderTextColor="#9AA5AC" {...props} style={[s.input, props.multiline && { height: 96, textAlignVertical: 'top' }, props.style]} />
      {hint && <Text style={s.hint}>{hint}</Text>}
    </View>
  )
}

export function Empty({ text }: { text: string }) {
  return <Text style={s.empty}>{text}</Text>
}

const s = StyleSheet.create({
  badge: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, fontSize: 11, fontWeight: '600', textTransform: 'capitalize', overflow: 'hidden' },
  button: { height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  outline: { borderWidth: 1.5, borderColor: colors.teal },
  buttonText: { fontSize: 16, fontWeight: '600' },
  label: { fontSize: 13, color: colors.muted, marginBottom: 6, fontWeight: '500' },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, backgroundColor: '#fff', color: '#111' },
  hint: { fontSize: 12, color: colors.muted, marginTop: 4 },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 48, paddingHorizontal: 32, fontSize: 15, lineHeight: 22 },
})
