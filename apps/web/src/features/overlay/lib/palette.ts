// Count nearby colors together so small JPEG variations don't split the same hue.
export function coverPalette(pixels: Uint8ClampedArray) {
	const buckets = new Map<
		number,
		{ count: number; r: number; g: number; b: number }
	>()
	for (let i = 0; i < pixels.length; i += 4) {
		if (pixels[i + 3] < 128) continue
		const r = pixels[i],
			g = pixels[i + 1],
			b = pixels[i + 2]
		const key = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5)
		const bin = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 }
		bin.count++
		bin.r += r
		bin.g += g
		bin.b += b
		buckets.set(key, bin)
	}
	const ranked = Array.from(buckets.values(), (bin) => {
		const rgb = [bin.r, bin.g, bin.b].map((n) => Math.round(n / bin.count))
		const chroma = Math.max(...rgb) - Math.min(...rgb)
		const score = bin.count * (1 + chroma / 40)
		return { rgb, score }
	})
	ranked.sort((a, b) => b.score - a.score)
	const chosen: Array<Array<number>> = []
	for (const { rgb } of ranked) {
		if (
			chosen.every(
				(other) => Math.hypot(...rgb.map((value, i) => value - other[i])) > 45
			)
		) {
			chosen.push(rgb)
		}
		if (chosen.length === 5) break
	}
	return chosen.map(
		(rgb) => '#' + rgb.map((n) => n.toString(16).padStart(2, '0')).join('')
	)
}

export function channels(hex: string) {
	return [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))
}

export function sampleCover(image: HTMLImageElement) {
	const canvas = document.createElement('canvas')
	canvas.width = canvas.height = 32
	const context = canvas.getContext('2d')
	if (!context) return { colors: [], pixel: image.src }
	context.drawImage(image, 0, 0, 32, 32)
	return {
		colors: coverPalette(context.getImageData(0, 0, 32, 32).data),
		pixel: canvas.toDataURL(),
	}
}
