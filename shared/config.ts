import { z } from 'zod'
import { isAppearance, type Appearance } from './appearance'

export const overlayConfig = z.strictObject({
	schemaVersion: z.literal(1),
	appearance: z.custom<Appearance>(isAppearance),
})

export type OverlayConfig = z.infer<typeof overlayConfig>
