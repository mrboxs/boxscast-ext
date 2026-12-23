/// <reference types="node" />
// Offline estimate. See docs/cloudflare-cost.md for rates and exclusions.
import { shouldPublish } from '@boxscast/shared/playback'
import type { Track } from '@boxscast/shared/protocol'

const hours = Number(process.argv[2] ?? 4)
const activeMs = Number(process.argv[3] ?? 5)
const saves = Number(process.argv[4] ?? 6)
if (
	!Number.isSafeInteger(saves) ||
	saves < 0 ||
	!(hours > 0 && hours <= 24 && activeMs > 0 && Number.isFinite(activeMs))
) {
	throw new Error(
		'Usage: vpx scripts/cost.ts [hours per day, 0 < h <= 24] [active ms per event, > 0] [dashboard saves per day, >= 0]'
	)
}

let updates = 0
let last: Track | null = null
const durationMs = 200000
for (let t = 0; t < hours * 3600000; t += 1000) {
	const track: Track = {
		id: 'spotify:track:' + Math.floor(t / durationMs),
		title: 'Example',
		artist: 'Artist',
		durationMs,
		positionMs: t % durationMs,
		updatedAt: t,
		playing: true,
	}
	if (shouldPublish(last, track)) {
		updates++
		last = track
	}
}

const days = 30
// A publisher, one viewer and one editor opening the dashboard each day.
const sockets = 3
const dailyRPCs = 1 // Editor ticket
const setupRPCs = 5 // Initialize, register expiry, exchange grant, schedule editor check, copy URL
const setupMessages = 2 // Migrate and request the pairing grant
const setupRequests = setupRPCs + setupMessages / 20
const checksPerDay = 24 * 4
const incoming = updates + sockets + saves
const million = 1_000_000
function overage(usage: number, included: number, rate: number) {
	return Math.max(0, Math.ceil((usage - included) / million)) * rate
}
process.stdout.write(
	`${hours} h/day, ${updates} playback updates, ${saves} dashboard saves, ${activeMs} ms/event\n`
)
for (const rooms of [100, 1000, 10000]) {
	const daily = rooms * (sockets + dailyRPCs + incoming / 20) + checksPerDay
	const requests = days * daily + rooms * setupRequests
	const events =
		rooms *
			(days * (incoming + sockets * 2 + dailyRPCs) +
				setupRPCs +
				setupMessages) +
		days * checksPerDay
	const duration = ((events * activeMs) / 1000 + rooms * days * sockets) * 0.125
	const usd =
		5 + overage(requests, million, 0.15) + overage(duration, 400000, 12.5)
	process.stdout.write(
		JSON.stringify({
			rooms,
			dailyRequests: Math.round(daily),
			firstDayRequests: Math.round(daily + rooms * setupRequests),
			monthlyRequests: Math.round(requests),
			monthlyGBSeconds: Math.ceil(duration),
			paidUSD: usd.toFixed(2),
		}) + '\n'
	)
}
