import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import * as SecureStore from 'expo-secure-store'
import { io, type Socket } from 'socket.io-client'
import { api, API_URL, ApiError, setToken, type Me } from './api'

type Status = 'loading' | 'offline' | 'ready'
type Session = {
  status: Status
  user: Me | null
  socket: Socket | null
  setUser: (u: Me) => void
  signIn: (path: '/auth/login' | '/auth/register', body: object) => Promise<void>
  signOut: () => Promise<void>
  retry: () => void
}

const SessionContext = createContext<Session>(null!)
export const useSession = () => useContext(SessionContext)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading')
  const [user, setUser] = useState<Me | null>(null)
  const [socket, setSocket] = useState<Socket | null>(null)

  async function start(token: string) {
    setToken(token)
    setUser(await api<Me>('/me'))
    // Socket.IO gives us live messages and call signalling; it reconnects by itself.
    setSocket(io(API_URL, { auth: { token }, transports: ['websocket'] }))
  }

  async function restore() {
    setStatus('loading')
    try {
      const token = await SecureStore.getItemAsync('token')
      if (token) await start(token)
      setStatus('ready')
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { // expired or revoked: sign in again
        await SecureStore.deleteItemAsync('token')
        setStatus('ready')
      } else setStatus('offline')
    }
  }

  useEffect(() => { restore() }, [])
  useEffect(() => () => { socket?.disconnect() }, [socket])

  const value: Session = {
    status, user, socket, setUser,
    retry: restore,
    async signIn(path, body) {
      const { token } = await api<{ token: string }>(path, { body })
      await SecureStore.setItemAsync('token', token)
      await start(token)
    },
    async signOut() {
      await SecureStore.deleteItemAsync('token')
      setToken(null)
      setUser(null)
      setSocket(null)
    },
  }
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}
