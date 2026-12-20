import { useEffect, useState } from 'react'
import { positionAt } from '@boxscast/shared/playback'
import type { Track } from '@boxscast/shared/protocol'

// Only mounted progress bars subscribe to the playback clock.
export function usePosition(track: Track) {
	const [now, setNow] = useState(Date.now)
	useEffect(() => {
		if (!track.playing) return
		const timer = setInterval(() => setNow(Date.now()), 250)
		return () => clearInterval(timer)
	}, [track.playing])
	return positionAt(track, now)
}
