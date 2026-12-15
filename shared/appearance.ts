export const themes = [
	'Album',
	'Midnight',
	'Paper',
	'Clear',
	'Liquid Glass',
] as const
export const delays = [0, 5, 10, 30] as const

export type Appearance = {
	theme: (typeof themes)[number]
	accent: string | null
	artwork: boolean
	progress: boolean
	hideAfter: (typeof delays)[number]
}

export const defaults: Appearance = {
	theme: 'Album',
	accent: null,
	artwork: true,
	progress: true,
	hideAfter: 5,
}

export function isAppearance(value: unknown): value is Appearance {
	if (!value || typeof value !== 'object') return false
	const appearance = value as Partial<Appearance>
	return (
		Object.keys(value).length === Object.keys(defaults).length &&
		themes.some((theme) => theme === appearance.theme) &&
		(appearance.accent === null ||
			(typeof appearance.accent === 'string' &&
				/^#[a-f\d]{6}$/i.test(appearance.accent))) &&
		typeof appearance.artwork === 'boolean' &&
		typeof appearance.progress === 'boolean' &&
		delays.some((delay) => delay === appearance.hideAfter)
	)
}

export function readAppearance(raw: string | null) {
	if (!raw) return defaults
	try {
		const value: unknown = JSON.parse(raw)
		if (isAppearance(value)) return value
	} catch {
		// Fall back when a local preference was interrupted or corrupted.
	}
	return defaults
}
