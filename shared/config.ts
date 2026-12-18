import { z } from 'zod'
import { isEditorAppearance, isAppearance, type Appearance } from './appearance'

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

export const configUpdate = z.strictObject({
	type: z.literal('config.update'),
	requestId: z.string().min(1).max(64),
	baseRevision: z.number().int().nonnegative(),
	config: overlayConfig.extend({
		appearance: z.custom<Appearance>(isEditorAppearance),
	}),
})

export type ConfigUpdate = z.infer<typeof configUpdate>
