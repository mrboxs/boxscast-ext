import { z } from 'zod'
import { overlayConfig, configUpdate, savedConfig } from './config'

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

// Unversioned clients still embed appearance in playback.
export const legacyTrack = track.extend({
	appearance: overlayConfig.shape.appearance.optional(),
})
export type LegacyTrack = z.infer<typeof legacyTrack>
const legacyPlayback = playback.extend({ track: legacyTrack.nullable() })

export const clientMessage = z.discriminatedUnion('type', [
	z.object({
		type: z.literal('auth'),
		token: z.string().length(72),
		protocol: z.literal(2).optional(),
	}),
	legacyPlayback.extend({ sequence: z.number().int().positive() }),
	configUpdate,
	z.strictObject({
		type: z.literal('migrate'),
		viewerToken: z.string().length(72),
		appearance: overlayConfig.shape.appearance.optional(),
	}),
	z.object({ type: z.literal('pair'), viewerToken: z.string().length(72) }),
	z.object({ type: z.literal('rotate') }),
])

export type ClientMessage = z.infer<typeof clientMessage>

const snapshot = savedConfig.extend({
	revision: z.number().int().nonnegative(),
	updatedAt: savedConfig.shape.updatedAt.nullable(),
})
const requestId = configUpdate.shape.requestId

export const serverMessage = z.discriminatedUnion('type', [
	z.object({
		type: z.literal('ready'),
		role: z.enum(['viewer', 'publisher', 'editor']),
		pairing: z.literal(true).optional(),
		migration: z.boolean().optional(),
		protocol: z.literal(2).optional(),
	}),
	z.object({ type: z.literal('migrated') }),
	snapshot.extend({ type: z.literal('config.snapshot') }),
	savedConfig.extend({ type: z.literal('config.updated') }),
	snapshot.extend({ type: z.literal('config.conflict'), requestId }),
	z.object({
		type: z.literal('config.saved'),
		requestId,
		revision: savedConfig.shape.revision,
	}),
	z.object({ type: z.literal('config.error'), requestId }),
	z.object({ type: z.literal('publisher.status'), connected: z.boolean() }),
	legacyPlayback.extend({
		ageMs: z.number().nonnegative().optional(),
		pausedForMs: z.number().nonnegative().optional(),
	}),
	z.object({ type: z.literal('pair.granted'), grant: z.string().length(72) }),
	z.object({ type: z.literal('pair.error') }),
	z.object({ type: z.literal('viewer.changed') }),
	z.object({ type: z.literal('rotated'), viewerToken: z.string() }),
])
export type ServerMessage = z.infer<typeof serverMessage>
