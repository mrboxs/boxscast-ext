import { version } from '../package.json'

const releaseKey = 'boxscast:github:release'
const checkedKey = 'boxscast:github:checked'
const day = 86_400_000

// Accept only stable release tags. Never use a remote URL or markup in Spotify.
export function newerRelease(tag: unknown, installed: string) {
	if (typeof tag !== 'string') return
	const match = /^v?((?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2})$/.exec(tag)
	if (!match) return
	const next = match[1].split('.').map(Number)
	const current = installed.split(/[+-]/)[0].split('.').map(Number)
	for (const [i, part] of next.entries()) {
		if (part !== current[i]) return part > current[i] ? match[1] : undefined
	}
	return installed.split('+')[0].includes('-') ? match[1] : undefined
}

export function cachedRelease() {
	return newerRelease(localStorage.getItem(releaseKey), version)
}

export async function checkRelease() {
	try {
		const now = Date.now()
		const last = Number(localStorage.getItem(checkedKey))
		if (last > 0 && now >= last && now - last < day) return
		// Reserve this check before awaiting so reconnects cannot duplicate it.
		localStorage.setItem(checkedKey, String(now))
		const response = await fetch(
			'https://api.github.com/repos/mrboxs/boxscast-ext/releases/latest',
			{
				credentials: 'omit',
				referrerPolicy: 'no-referrer',
				signal: AbortSignal.timeout(5000),
			}
		)
		if (!response.ok) return
		const release = await response.json()
		if (
			!release ||
			typeof release !== 'object' ||
			!('tag_name' in release) ||
			!('draft' in release) ||
			release.draft !== false ||
			!('prerelease' in release) ||
			release.prerelease !== false
		) {
			return
		}
		const latest = newerRelease(release.tag_name, version)
		if (!latest || latest === cachedRelease()) return
		localStorage.setItem(releaseKey, latest)
		return latest
	} catch {
		// Missing releases, offline requests and storage failures never block playback.
	}
}
