import { Router } from 'express'
import type { Request, Response, NextFunction } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { User, ROLES, publicUser } from './models.ts'

const secret = () => process.env.JWT_SECRET!

export const signToken = (userId: unknown) => jwt.sign({ sub: String(userId) }, secret(), { expiresIn: '7d' })

export async function userFromToken(token?: string) {
  if (!token) return null
  try {
    const { sub } = jwt.verify(token, secret()) as { sub: string }
    return await User.findById(sub)
  } catch { return null }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const user = await userFromToken(req.get('authorization')?.replace(/^Bearer /, ''))
  if (!user) return res.status(401).json({ error: 'Not signed in' })
  ;(req as any).user = user
  next()
}

export const requireRole = (...roles: string[]) => (req: Request, res: Response, next: NextFunction) =>
  roles.includes((req as any).user.role) ? next() : res.status(403).json({ error: `Only ${roles.join(' or ')} accounts can do this` })

// The signed-in user's own view of themselves (still no password hash).
const self = (u: any) => ({ ...publicUser(u), email: u.email, phone: u.phone, acceptCalls: u.acceptCalls, blocked: u.blocked.map(String) })

export const authRouter = Router()

const limiter = rateLimit({ windowMs: 15 * 60_000, limit: 50, standardHeaders: true, legacyHeaders: false })

authRouter.post('/auth/register', limiter, async (req, res) => {
  const body = z.object({
    name: z.string().trim().min(2).max(60),
    email: z.email(),
    password: z.string().min(8).max(100),
    role: z.enum(ROLES),
    phone: z.string().max(20).optional(),
  }).parse(req.body)
  if (await User.exists({ email: body.email.toLowerCase() })) return res.status(409).json({ error: 'Email already registered' })
  const user = await User.create({ ...body, passwordHash: await bcrypt.hash(body.password, 10) })
  res.status(201).json({ token: signToken(user._id), user: self(user) })
})

authRouter.post('/auth/login', limiter, async (req, res) => {
  const { email, password } = z.object({ email: z.string(), password: z.string() }).parse(req.body)
  const user = await User.findOne({ email: email.toLowerCase().trim() })
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) return res.status(401).json({ error: 'Invalid email or password' })
  res.json({ token: signToken(user._id), user: self(user) })
})

authRouter.get('/me', requireAuth, (req, res) => { res.json(self((req as any).user)) })

authRouter.patch('/me', requireAuth, async (req, res) => {
  const body = z.object({ acceptCalls: z.boolean() }).partial().parse(req.body)
  const user = (req as any).user
  Object.assign(user, body)
  await user.save()
  res.json(self(user))
})

authRouter.post('/users/:id/block', requireAuth, async (req, res) => {
  const user = (req as any).user
  await User.updateOne({ _id: user._id }, { $addToSet: { blocked: req.params.id } })
  res.status(204).end()
})

authRouter.delete('/users/:id/block', requireAuth, async (req, res) => {
  const user = (req as any).user
  await User.updateOne({ _id: user._id }, { $pull: { blocked: req.params.id } })
  res.status(204).end()
})
