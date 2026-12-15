import { z } from 'zod'
import { overlayConfig } from './config'

const track = z.object({
	id: z.string().max(128),
	title: z.string().max(512),
	artist: z.string().max(512),
	artworkId: z
		.string()
		.regex(/^[a-f0-9]{40}$/)
		.optional(),
	durationMs: z.number().positive(),
	positionMs: z.number().nonnegative(),
	playing: z.boolean(),
	updatedAt: z.number().nonnegative(),
})
export type Track = z.infer<typeof track>

export const playback = z.object({
	type: z.literal('playback'),
	track: track.nullable(),
})

// Keep the existing wire format until rooms negotiate separate config messages.
export const legacyTrack = track.extend({
	appearance: overlayConfig.shape.appearance.optional(),
})
export type LegacyTrack = z.infer<typeof legacyTrack>
const legacyPlayback = playback.extend({ track: legacyTrack.nullable() })

export const clientMessage = z.discriminatedUnion('type', [
	z.object({ type: z.literal('auth'), token: z.string().length(72) }),
	legacyPlayback.extend({ sequence: z.number().int().positive() }),
	z.object({ type: z.literal('rotate') }),
])

export const serverMessage = z.discriminatedUnion('type', [
	z.object({ type: z.literal('ready'), role: z.enum(['viewer', 'publisher']) }),
	legacyPlayback.extend({ ageMs: z.number().nonnegative().optional() }),
	z.object({ type: z.literal('rotated'), viewerToken: z.string() }),
])
export type ServerMessage = z.infer<typeof serverMessage>
