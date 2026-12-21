type ArtworkSource = {
	metadata?: Record<string, string | undefined>
	images?: Array<{ url: string }>
	album?: { images?: Array<{ url: string }> }
}

// Only send the Spotify image identifier. Local file paths and arbitrary hosts stay private.
export function artworkId(item: ArtworkSource) {
	const { metadata } = item
	const sources = [
		metadata?.image_url,
		metadata?.image_large_url,
		metadata?.image_xlarge_url,
		...(item.album?.images ?? []).map((image) => image.url),
		...(item.images ?? []).map((image) => image.url),
		metadata?.image_small_url,
	]
	for (const source of sources) {
		if (!source) continue
		const match =
			/^(?:spotify:image:|https:\/\/i\.scdn\.co\/image\/)([a-f\d]{40})$/i.exec(
				source
			)
		if (match) return match[1].toLowerCase()
	}
}
