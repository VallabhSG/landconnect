import express from 'express'
import type { Request, Response, NextFunction } from 'express'
import helmet from 'helmet'
import mongoose from 'mongoose'
import { createServer } from 'node:http'
import { Server } from 'socket.io'
import { ZodError } from 'zod'
import { authRouter, userFromToken } from './auth.ts'
import { listingsRouter } from './listings.ts'
import { chatRouter } from './chat.ts'
import { callsRouter, registerCallHandlers } from './calls.ts'

export function createApp() {
  const app = express()
  app.set('trust proxy', 1) // behind Render's proxy: rate-limit by the real client IP
  app.use(helmet(), express.json({ limit: '100kb' }))

  app.get('/health', (_req, res) => { res.json({ ok: true }) })
  app.use(authRouter, listingsRouter, chatRouter, callsRouter)
  app.use((_req, res) => { res.status(404).json({ error: 'Not found' }) })

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ZodError) return res.status(400).json({ error: err.issues.map(i => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ') })
    if (err instanceof mongoose.Error.CastError) return res.status(404).json({ error: 'Not found' })
    if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'Images must be under 5 MB' })
    if (err.status && err.status < 500) return res.status(err.status).json({ error: err.message })
    console.error(err)
    res.status(500).json({ error: 'Something went wrong' })
  })

  // Socket.IO carries server -> client pushes (new messages) and call signalling.
  const server = createServer(app)
  const io = new Server(server)
  app.set('io', io)
  io.use(async (socket, next) => {
    const user = await userFromToken(socket.handshake.auth?.token)
    if (!user) return next(new Error('unauthorized'))
    socket.data.user = user
    next()
  })
  io.on('connection', socket => {
    socket.join(`user:${socket.data.user._id}`) // every device of a user shares this room
    registerCallHandlers(io, socket)
  })

  return { app, server, io }
}
