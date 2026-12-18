import { Tabs } from 'expo-router/js-tabs'
import { Ionicons } from '@expo/vector-icons'
import { colors } from '@/components/ui'

const icon = (name: any) => ({ color, size }: { color: any, size: number }) => <Ionicons name={name} color={color} size={size} />

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{
      headerStyle: { backgroundColor: colors.green },
      headerTintColor: '#fff',
      headerTitleStyle: { fontWeight: '600' },
      tabBarActiveTintColor: colors.green,
    }}>
      <Tabs.Screen name="index" options={{ title: 'Community', tabBarIcon: icon('map-outline') }} />
      <Tabs.Screen name="chats" options={{ title: 'Chats', tabBarIcon: icon('chatbubbles-outline') }} />
      <Tabs.Screen name="calls" options={{ title: 'Calls', tabBarIcon: icon('call-outline') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: icon('person-circle-outline') }} />
    </Tabs>
  )
}
