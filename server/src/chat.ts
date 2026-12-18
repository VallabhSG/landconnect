import { Router } from 'express'
import { z } from 'zod'
import { Conversation, Listing, Message, User } from './models.ts'
import { requireAuth } from './auth.ts'
import { liveKit } from './calls.ts'

const populateMembers = [{ path: 'members', select: 'name role' }, { path: 'listing', select: 'title images price' }]

// Loads a conversation only if the user is a member: the core privacy rule for chat, calls and meetings.
export const memberConversation = (id: string, userId: unknown) => Conversation.findOne({ _id: id, members: userId })

export const chatRouter = Router()

// Start (or reopen) a private chat with a listing's owner. The only way strangers get connected.
chatRouter.post('/listings/:id/contact', requireAuth, async (req, res) => {
  const me = (req as any).user
  const listing = await Listing.findById(req.params.id)
  if (!listing) return res.status(404).json({ error: 'Listing not found' })
  if (listing.owner.equals(me._id)) return res.status(400).json({ error: 'This is your own listing' })
  if (await User.exists({ _id: listing.owner, blocked: me._id })) return res.status(403).json({ error: 'You cannot contact this user' })
  const members = [me._id, listing.owner]
  const existing = await Conversation.findOne({ type: 'direct', listing: listing._id, members: { $all: members, $size: 2 } })
  const convo = existing ?? await Conversation.create({ type: 'direct', listing: listing._id, members })
  res.json(await convo.populate(populateMembers))
})

chatRouter.get('/conversations', requireAuth, async (req, res) => {
  const me = (req as any).user
  res.json(await Conversation.find({ members: me._id }).sort({ updatedAt: -1 }).populate(populateMembers))
})

chatRouter.get('/conversations/:id', requireAuth, async (req, res) => {
  const convo = await memberConversation(req.params.id, (req as any).user._id).populate(populateMembers)
  convo ? res.json(convo) : res.status(404).json({ error: 'Conversation not found' })
})

chatRouter.get('/conversations/:id/messages', requireAuth, async (req, res) => {
  if (!(await memberConversation(req.params.id, (req as any).user._id))) return res.status(404).json({ error: 'Conversation not found' })
  const messages = await Message.find({ conversation: req.params.id }).sort({ createdAt: -1 }).limit(100)
  res.json(messages.reverse())
})

chatRouter.post('/conversations/:id/messages', requireAuth, async (req, res) => {
  const me = (req as any).user
  const { text } = z.object({ text: z.string().trim().min(1).max(2000) }).parse(req.body)
  const convo = await memberConversation(req.params.id, me._id)
  if (!convo) return res.status(404).json({ error: 'Conversation not found' })
  const other = convo.members.find(m => !m.equals(me._id))
  if (convo.type === 'direct' && await User.exists({ _id: other, blocked: me._id })) return res.status(403).json({ error: 'You cannot message this user' })
  const message = await Message.create({ conversation: convo._id, sender: me._id, text })
  convo.lastMessage = { text, at: message.get('createdAt') }
  await convo.save()
  const io = req.app.get('io')
  for (const m of convo.members) io?.to(`user:${m}`).emit('message:new', message.toJSON())
  res.status(201).json(message)
})

// Meeting room: a group chat whose members can join one shared video room.
// Members must be people you already have a chat with, so rooms can't be used to reach strangers.
chatRouter.post('/rooms', requireAuth, async (req, res) => {
  const me = (req as any).user
  const { title, memberIds, listingId } = z.object({
    title: z.string().trim().min(2).max(80),
    memberIds: z.array(z.string()).min(1).max(10),
    listingId: z.string().optional(),
  }).parse(req.body)
  const contacts = (await Conversation.find({ type: 'direct', members: me._id }).distinct('members')).map(String)
  if (!memberIds.every(id => contacts.includes(id))) return res.status(403).json({ error: 'You can only invite people you have chatted with' })
  const room = await Conversation.create({ type: 'room', title, listing: listingId, members: [me._id, ...new Set(memberIds.filter(id => id !== String(me._id)))] })
  res.status(201).json(await room.populate(populateMembers))
})

chatRouter.post('/conversations/:id/meeting', requireAuth, async (req, res) => {
  const me = (req as any).user
  const convo = await memberConversation(req.params.id, me._id)
  if (convo?.type !== 'room') return res.status(404).json({ error: 'Meeting room not found' })
  res.json(await liveKit(`room-${convo._id}`, me))
})
