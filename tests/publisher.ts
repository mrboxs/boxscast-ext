import assert from 'node:assert/strict'
import type { BrowserContext } from 'playwright-core'
import type { z } from 'zod'
import type { Appearance } from '@boxscast/shared/appearance'
import { session } from './room-client'

const hosted = 'https://boxscast-ext.isntboxs.workers.dev'
const key = 'boxscast:' + hosted

// Run the actual IIFE in a disposable Chromium profile. Keep its hosted storage
// keys and pairing links, but send sessions and room traffic only to loopback.
export async function publish(
	profile: BrowserContext,
	origin: string,
	bundle: string,
	title: string,
	first = false
) {
	const page = await profile.newPage()
	let migrations = 0
	page.on('websocket', (socket) => {
		socket.on('framesent', ({ payload }) => {
			const frame: unknown = JSON.parse(String(payload))
			if (
				frame &&
				typeof frame === 'object' &&
				'type' in frame &&
				frame.type === 'migrate'
			) {
				migrations++
			}
		})
	})
	await page.route('**/*', (route) => {
		const url = route.request().url()
		if (url === origin + '/licenses') return route.continue()
		if (url === origin + '/api/sessions' && first) return route.continue()
		return route.abort()
	})
	// Use a real plain-text response to establish Chromium's loopback address
	// space without launching either website in the Spotify profile.
	await page.goto(origin + '/licenses')
	const opened = await page.evaluateHandle(
		(fixture) => {
			document.body.replaceChildren()
			const request = window.fetch
			window.fetch = (url, init) => {
				if (url === fixture.hosted + '/api/sessions') {
					return request('/api/sessions', init)
				}
				// The release check must never leave this profile.
				return Promise.resolve(new Response(null, { status: 404 }))
			}
			window.WebSocket = class extends WebSocket {
				constructor(url: string | URL) {
					const target = new URL(url)
					if (
						target.origin !== fixture.hosted.replace('https:', 'wss:') ||
						!/^\/rooms\/[\da-f-]+$/.test(target.pathname) ||
						target.search
					) {
						throw new Error('Unexpected publisher socket')
					}
					super('ws://' + location.host + target.pathname)
				}
			}
			let dashboard = ''
			window.open = (url) => {
				const link = new URL(String(url))
				if (link.origin !== fixture.hosted || link.search) {
					throw new Error('Unexpected dashboard origin')
				}
				dashboard = link.pathname + link.hash
				return null
			}
			class Item {
				trailingIcon = ''
				constructor(_name: string, _enabled: boolean, onClick: () => void) {
					const menu = document.createElement('button')
					menu.textContent = 'Boxscast'
					menu.onclick = onClick
					document.body.append(menu)
				}
				register() {
					/* The menu is always visible. */
				}
			}
			Object.assign(window, {
				Spicetify: {
					Menu: { Item },
					PopupModal: {
						display: ({ content }: { content: HTMLElement }) =>
							document.body.append(content),
					},
					showNotification() {
						/* The popup shows status. */
					},
					Player: {
						data: {
							item: { uri: 'spotify:track:upgrade', name: fixture.title },
						},
						getDuration: () => 180000,
						getProgress: () => 42000,
						isPlaying: () => true,
						addEventListener() {
							/* One track per visit. */
						},
					},
				},
			})
			return () => dashboard
		},
		{ hosted, title }
	)
	await page.addScriptTag({ content: bundle })
	const button = (name: string) =>
		page.getByRole('button', { name, exact: true })
	await button('Boxscast').click()
	if (first) await button('Connect').click()
	await button('Disconnect').waitFor()
	const room = session.parse(
		JSON.parse(
			await page.evaluate((name) => localStorage.getItem(name) ?? 'null', key)
		)
	)
	return {
		room,
		migrations,
		close: () => page.close(),
		async pair() {
			await button('Open Dashboard').click()
			await page.waitForFunction((read) => !!read(), opened)
			const path = await opened.evaluate((read) => read())
			assert(
				path.startsWith('/dashboard/' + room.id + '#'),
				'Missing pairing grant'
			)
			return origin + path
		},
	}
}

export async function seedLegacyProfile(
	profile: BrowserContext,
	origin: string,
	room: z.infer<typeof session>,
	appearance: Appearance
) {
	const page = await profile.newPage()
	await page.goto(origin + '/')
	await page.evaluate(
		(legacy) => {
			localStorage.setItem(legacy.key, JSON.stringify(legacy.room))
			localStorage.setItem(legacy.key + ':enabled', 'true')
			localStorage.setItem(
				legacy.key + ':appearance',
				JSON.stringify(legacy.appearance)
			)
		},
		{ key, room, appearance }
	)
	await page.close()
}
