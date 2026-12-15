// Count nearby colors together so small JPEG variations don't split the same hue.
export function dominantColor(pixels: Uint8ClampedArray) {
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
	let best = 0
	let color = '193 250 119'
	for (const bin of buckets.values()) {
		const rgb = [bin.r, bin.g, bin.b].map((n) => Math.round(n / bin.count))
		const chroma = Math.max(...rgb) - Math.min(...rgb)
		const score = bin.count * (1 + chroma / 40)
		if (score > best) {
			color = rgb.join(' ')
			best = score
		}
	}
	return color
}

export function sampleCover(image: HTMLImageElement) {
	const canvas = document.createElement('canvas')
	canvas.width = canvas.height = 32
	const context = canvas.getContext('2d')
	if (!context) return
	context.drawImage(image, 0, 0, 32, 32)
	return dominantColor(context.getImageData(0, 0, 32, 32).data)
}
