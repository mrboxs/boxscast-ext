export const classic = [
	'Album',
	'Midnight',
	'Paper',
	'Clear',
	'Liquid Glass',
] as const
export const stickers = ['Berry Pop', 'Space Cat', 'Mixtape', 'Matcha'] as const
export const pixels = ['Pocket', 'Night Rail', 'Dungeon', 'Sunny Farm'] as const
export const themes = [...classic, ...stickers, ...pixels] as const
export type IllustratedTheme =
	| (typeof stickers)[number]
	| (typeof pixels)[number]

export function illustrated(
	theme: Appearance['theme']
): theme is IllustratedTheme {
	return !classic.some((name) => name === theme)
}
export const delays = [0, 5, 10, 30] as const

export type Appearance = {
	theme: (typeof themes)[number]
	accent: string | null
	artwork: boolean
	vinyl?: boolean
	progress: boolean
	hideAfter: (typeof delays)[number]
}

export const defaults: Appearance = {
	theme: 'Album',
	accent: null,
	artwork: true,
	vinyl: false,
	progress: true,
	hideAfter: 5,
}

export function isAppearance(value: unknown): value is Appearance {
	return (
		isEditorAppearance(value) &&
		(value.accent !== 'original' || illustrated(value.theme))
	)
}

// V1 editors can carry an illustrated palette over to a Classic theme.
export function isEditorAppearance(value: unknown): value is Appearance {
	if (!value || typeof value !== 'object') return false
	const appearance = value as Partial<Appearance>
	return (
		Object.keys(value).every((key) => Object.hasOwn(defaults, key)) &&
		(!('vinyl' in appearance) || typeof appearance.vinyl === 'boolean') &&
		themes.some((theme) => theme === appearance.theme) &&
		(appearance.accent === null ||
			appearance.accent === 'original' ||
			(typeof appearance.accent === 'string' &&
				/^#[a-f\d]{6}$/i.test(appearance.accent))) &&
		typeof appearance.artwork === 'boolean' &&
		typeof appearance.progress === 'boolean' &&
		delays.some((delay) => delay === appearance.hideAfter)
	)
}

export function readAppearance(raw: string | null) {
	if (!raw) return
	try {
		const value: unknown = JSON.parse(raw)
		if (isAppearance(value)) return value
	} catch {
		// Missing or corrupt preferences must not create a saved revision.
	}
}
