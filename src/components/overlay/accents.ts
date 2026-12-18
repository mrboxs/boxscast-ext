import { channels } from './palette'

type RGB = Array<number>
function luminance(rgb: RGB) {
	const [r, g, b] = rgb
		.map((n) => n / 255)
		.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
	return r * 0.2126 + g * 0.7152 + b * 0.0722
}

export function lightSwatch(hex: string) {
	return luminance(channels(hex)) > 0.18
}

// Preserve the chosen hue, bounding relative luminance by role so even
// black, white and saturated yellow can be used for both text and surfaces.
function tone(rgb: RGB, min: number, max: number) {
	const y = luminance(rgb)
	const end = y < min ? 255 : 0
	let result = rgb
	if (y < min || y > max) {
		for (let i = 1; i <= 100; i++) {
			result = rgb.map((n) => Math.round(n + ((end - n) * i) / 100))
			const l = luminance(result)
			if (l >= min && l <= max) break
		}
	}
	return '#' + result.map((n) => n.toString(16).padStart(2, '0')).join('')
}

export function accentColors(source: string) {
	const rgb = channels(source)
	const hi = Math.max(...rgb),
		lo = Math.min(...rgb),
		span = hi - lo
	const saturation = span / Math.max(1, 255 - Math.abs(hi + lo - 255))
	const strength =
		Math.min(1, saturation * 1.16 + 0.09) * Math.min(1, span / 14)
	function shade(light: number, scale = 1) {
		const width = Math.min(light, 1 - light) * Math.min(1, strength * scale)
		return rgb.map((v) =>
			Math.round(255 * (light + width * (span ? ((v - lo) * 2) / span - 1 : 0)))
		)
	}
	const y = luminance(rgb)
	const shift = ((hi + lo) / 510 - 0.5) * 0.14
	return {
		'--ink':
			y < 0.038 ? source : tone(shade(0.16 + shift * 0.5, 0.8), 0.012, 0.04),
		'--shade': tone(shade(0.23 + shift * 0.5, 0.74), 0.035, 0.082),
		'--deep': tone(shade(0.3 + shift, 0.95), 0.054, 0.122),
		'--muted-ink': tone(shade(0.41 + shift, 0.64), 0.095, 0.19),
		'--strong': tone(y < 0.075 && span > 12 ? shade(0.48) : rgb, 0.095, 0.36),
		'--mid': tone(shade(0.62 + shift), 0.22, 0.49),
		'--bright': tone(
			y < 0.4 && span > 12 ? shade(0.735 + shift * 0.4, 1.17) : rgb,
			0.48,
			0.86
		),
		'--pale': tone(shade(0.88 + shift * 0.55, 0.95), 0.7, 0.92),
		'--paper':
			y > 0.91 ? source : tone(shade(0.954 + shift * 0.32, 0.9), 0.88, 0.99),
	}
}
