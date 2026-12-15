import { z } from 'zod'
import { isAppearance, type Appearance } from './appearance'

export const playback = z.object({
	type: z.literal('playback'),
	track: z
		.object({
			id: z.string().max(128),
			appearance: z.custom<Appearance>(isAppearance).optional(),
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
		.nullable(),
})

export type Track = NonNullable<z.infer<typeof playback>['track']>

export const clientMessage = z.discriminatedUnion('type', [
	z.object({ type: z.literal('auth'), token: z.string().length(72) }),
	playback.extend({ sequence: z.number().int().positive() }),
	z.object({ type: z.literal('rotate') }),
])

export const serverMessage = z.discriminatedUnion('type', [
	z.object({ type: z.literal('ready'), role: z.enum(['viewer', 'publisher']) }),
	playback.extend({ ageMs: z.number().nonnegative().optional() }),
	z.object({ type: z.literal('rotated'), viewerToken: z.string() }),
])
export type ServerMessage = z.infer<typeof serverMessage>
