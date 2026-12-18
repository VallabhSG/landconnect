export const API_URL = process.env.EXPO_PUBLIC_API_URL!

export type Role = 'buyer' | 'seller' | 'broker'
export type PublicUser = { id: string, name: string, role: Role }
export type Me = PublicUser & { email: string, phone?: string, acceptCalls: boolean, blocked: string[] }
export type Listing = {
  id: string, owner: PublicUser, title: string, description: string, price: number, areaSqft?: number,
  address: string, location: { coordinates: [number, number] }, images: string[], status: 'active' | 'sold', createdAt: string,
}
export type Conversation = {
  id: string, type: 'direct' | 'room', members: PublicUser[], title?: string, updatedAt: string,
  listing?: { id: string, title: string, images: string[], price: number }, lastMessage?: { text: string, at: string },
}
export type Message = { id: string, conversation: string, sender: string, text: string, createdAt: string }
export type CallLog = {
  id: string, conversation: string, caller: PublicUser, callee: PublicUser, kind: 'audio' | 'video',
  status: 'ringing' | 'accepted' | 'rejected' | 'missed' | 'ended', createdAt: string, answeredAt?: string, endedAt?: string,
}

let token: string | null = null
export const setToken = (t: string | null) => { token = t }

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message) }
}

export async function api<T = any>(path: string, { method, body }: { method?: string, body?: unknown } = {}): Promise<T> {
  const res = await fetch(API_URL + path, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(data.error ?? `Request failed (${res.status})`, res.status)
  return data
}

// XHR, not fetch: Expo's fetch (the global fetch since SDK 52+) rejects React Native's { uri } FormData parts,
// while React Native's XHR streams the file from its uri.
export function uploadImage(uri: string, type = 'image/jpeg') {
  const form = new FormData()
  form.append('image', { uri, type, name: `photo.${type.split('/')[1] ?? 'jpg'}` } as any)
  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', API_URL + '/images')
    xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    xhr.onload = () => {
      let data: any = {}
      try { data = JSON.parse(xhr.responseText) } catch {}
      if (xhr.status < 300) resolve(data.id)
      else reject(new ApiError(data.error ?? 'Upload failed', xhr.status))
    }
    xhr.onerror = () => reject(new ApiError('Upload failed. Check your connection.', 0))
    xhr.send(form)
  })
}

export const imageUrl = (id: string) => `${API_URL}/images/${id}`

export const formatPrice = (n: number) => '₹' + n.toLocaleString('en-IN')
export const shortPrice = (n: number) =>
  n >= 1e7 ? `₹${+(n / 1e7).toFixed(2)} Cr` : n >= 1e5 ? `₹${+(n / 1e5).toFixed(1)} L` : formatPrice(n)

export function timeLabel(iso?: string) {
  if (!iso) return ''
  const d = new Date(iso)
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString([], { day: 'numeric', month: 'short' })
}

export const chatTitle = (c: Conversation, myId: string) =>
  c.type === 'room' ? c.title! : c.members.find(m => m.id !== myId)?.name ?? 'Chat'
