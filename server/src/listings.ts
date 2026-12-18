import { Router } from 'express'
import mongoose from 'mongoose'
import multer from 'multer'
import { z } from 'zod'
import { Readable } from 'node:stream'
import { Listing } from './models.ts'
import { requireAuth, requireRole } from './auth.ts'

const bucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db!, { bucketName: 'images' })
const upload = multer({ limits: { fileSize: 5 * 1024 * 1024 } })

const listingBody = z.object({
  title: z.string().trim().min(3).max(100),
  description: z.string().max(2000).default(''),
  price: z.number().positive(),
  areaSqft: z.number().positive().optional(),
  address: z.string().max(200).default(''),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  images: z.array(z.string().regex(/^[a-f0-9]{24}$/)).max(8).default([]),
  status: z.enum(['active', 'sold']).optional(),
})

const toDoc = ({ lat, lng, ...rest }: any) => ({ ...rest, ...(lat !== undefined && { location: { type: 'Point', coordinates: [lng, lat] } }) })
const populateOwner = { path: 'owner', select: 'name role' } // never email/phone

export const listingsRouter = Router()

listingsRouter.get('/listings', requireAuth, async (req, res) => {
  const { q, near } = req.query as Record<string, string | undefined>
  const filter: any = { status: 'active' }
  if (q) filter.title = { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' }
  if (near) { // "lng,lat": nearest first
    const [lng, lat] = near.split(',').map(Number)
    filter.location = { $near: { $geometry: { type: 'Point', coordinates: [lng, lat] } } }
  }
  const listings = await Listing.find(filter).sort(near ? undefined : { createdAt: -1 }).limit(100).populate(populateOwner)
  res.json(listings)
})

listingsRouter.get('/listings/mine', requireAuth, async (req, res) => {
  res.json(await Listing.find({ owner: (req as any).user._id }).sort({ createdAt: -1 }).populate(populateOwner))
})

listingsRouter.get('/listings/:id', requireAuth, async (req, res) => {
  const listing = await Listing.findById(req.params.id).populate(populateOwner)
  listing ? res.json(listing) : res.status(404).json({ error: 'Listing not found' })
})

listingsRouter.post('/listings', requireAuth, requireRole('seller', 'broker'), async (req, res) => {
  const listing = await Listing.create({ ...toDoc(listingBody.parse(req.body)), owner: (req as any).user._id })
  res.status(201).json(await listing.populate(populateOwner))
})

// Owner-only: the filter includes owner, so another user's id simply finds nothing.
listingsRouter.patch('/listings/:id', requireAuth, async (req, res) => {
  const listing = await Listing.findOneAndUpdate(
    { _id: req.params.id, owner: (req as any).user._id },
    toDoc(listingBody.partial().parse(req.body)),
    { returnDocument: 'after' },
  ).populate(populateOwner)
  listing ? res.json(listing) : res.status(403).json({ error: 'You can only edit your own listings' })
})

listingsRouter.delete('/listings/:id', requireAuth, async (req, res) => {
  const { deletedCount } = await Listing.deleteOne({ _id: req.params.id, owner: (req as any).user._id })
  deletedCount ? res.status(204).end() : res.status(403).json({ error: 'You can only delete your own listings' })
})

listingsRouter.post('/images', requireAuth, requireRole('seller', 'broker'), upload.single('image'), async (req, res) => {
  const file = req.file
  if (!file?.mimetype.startsWith('image/')) return res.status(400).json({ error: 'Send an image in the "image" field' })
  const stream = bucket().openUploadStream(file.originalname, { metadata: { contentType: file.mimetype, owner: (req as any).user._id } })
  await new Promise((ok, fail) => Readable.from(file.buffer).pipe(stream).on('finish', ok).on('error', fail))
  res.status(201).json({ id: String(stream.id) })
})

// Public on purpose: listing photos are marketing content, like a property portal's.
listingsRouter.get('/images/:id', async (req, res) => {
  if (!/^[a-f0-9]{24}$/.test(req.params.id)) return res.status(404).end()
  const id = new mongoose.Types.ObjectId(req.params.id)
  const [file] = await bucket().find({ _id: id }).toArray()
  if (!file) return res.status(404).end()
  res.set({ 'Content-Type': file.metadata?.contentType ?? 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable' })
  bucket().openDownloadStream(id).pipe(res)
})
