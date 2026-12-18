import mongoose, { Schema } from 'mongoose'

// API JSON uses `id`, not `_id`/`__v`, everywhere (populated docs too).
mongoose.set('toJSON', { virtuals: true, versionKey: false, transform: (_doc: any, ret: any) => { delete ret._id } })

const ref = (model: string) => ({ type: Schema.Types.ObjectId, ref: model })

export const ROLES = ['buyer', 'seller', 'broker'] as const

export const User = mongoose.model('User', new Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone: String, // private: never leaves the server
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ROLES, required: true },
  acceptCalls: { type: Boolean, default: true },
  blocked: [ref('User')],
}, { timestamps: true }))

export const Listing = mongoose.model('Listing', new Schema({
  owner: { ...ref('User'), required: true, index: true },
  title: { type: String, required: true },
  description: { type: String, default: '' },
  price: { type: Number, required: true }, // INR
  areaSqft: Number,
  address: { type: String, default: '' },
  location: { // GeoJSON, [lng, lat]
    type: { type: String, enum: ['Point'], default: 'Point' },
    coordinates: { type: [Number], required: true },
  },
  images: [Schema.Types.ObjectId], // GridFS file ids
  status: { type: String, enum: ['active', 'sold'], default: 'active' },
}, { timestamps: true }).index({ location: '2dsphere' }))

// type 'direct' = buyer <-> listing owner; 'room' = meeting room (group)
export const Conversation = mongoose.model('Conversation', new Schema({
  type: { type: String, enum: ['direct', 'room'], required: true },
  members: { type: [ref('User')], index: true },
  listing: ref('Listing'),
  title: String,
  lastMessage: { text: String, at: Date },
}, { timestamps: true }))

export const Message = mongoose.model('Message', new Schema({
  conversation: { ...ref('Conversation'), required: true, index: true },
  sender: { ...ref('User'), required: true },
  text: { type: String, required: true },
}, { timestamps: true }))

export const Call = mongoose.model('Call', new Schema({
  conversation: ref('Conversation'),
  caller: { ...ref('User'), required: true, index: true },
  callee: { ...ref('User'), required: true, index: true },
  kind: { type: String, enum: ['audio', 'video'], required: true },
  status: { type: String, enum: ['ringing', 'accepted', 'rejected', 'missed', 'ended'], default: 'ringing' },
  answeredAt: Date,
  endedAt: Date,
}, { timestamps: true }))

// The only shape of another user the API ever returns: no email, no phone.
export const publicUser = (u: any) => u && ({ id: String(u._id), name: u.name, role: u.role })
