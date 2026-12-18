import mongoose from 'mongoose'
import { createApp } from './app.ts'

for (const key of ['MONGODB_URI', 'JWT_SECRET', 'LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET'])
  if (!process.env[key]) throw new Error(`Missing env var ${key} (see .env.example)`)

await mongoose.connect(process.env.MONGODB_URI!)
const { server } = createApp()
const port = Number(process.env.PORT) || 4000
server.listen(port, () => console.log(`LandConnect API on :${port}`))
