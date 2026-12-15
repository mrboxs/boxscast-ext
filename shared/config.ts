import { z } from 'zod'
import { isAppearance, type Appearance } from './appearance'

export const overlayConfig = z.strictObject({
	schemaVersion: z.literal(1),
	appearance: z.custom<Appearance>(isAppearance),
})

export type OverlayConfig = z.infer<typeof overlayConfig>

export const savedConfig = z.strictObject({
	revision: z.number().int().positive(),
	updatedAt: z.number().int().nonnegative(),
	config: overlayConfig,
})

export type SavedConfig = z.infer<typeof savedConfig>

export const configUpdate = z.strictObject({
	type: z.literal('config.update'),
	requestId: z.string().min(1).max(64),
	baseRevision: z.number().int().nonnegative(),
	config: overlayConfig,
})

export type ConfigUpdate = z.infer<typeof configUpdate>
