import { useEffect, useState } from 'react'
import { NowPlaying } from '../src/components/overlay/NowPlaying'
import { defaults, delays, themes, type Appearance } from '../shared/appearance'
import type { Track } from '../shared/protocol'
import { shouldPublish } from '../shared/playback'

export type Status =
	| 'Off'
	| 'Connecting'
	| 'Connected'
	| 'Reconnecting'
	| 'Disconnected'

export type Controls = {
	status: Status
	appearance: Appearance
	pairing: boolean
	track: () => Track | null
	broadcast: (enable: boolean) => void
	dashboard: () => void
	update: (appearance: Appearance) => void
}
const sample: Track = {
	id: 'sample',
	title: 'Midnight Lights',
	artist: 'The Moonlit Hours',
	durationMs: 233000,
	positionMs: 87000,
	playing: false,
	updatedAt: 0,
}

function Preview({
	track,
	appearance,
}: Pick<Controls, 'track' | 'appearance'>) {
	const [current, setCurrent] = useState(track)
	useEffect(() => {
		const timer = setInterval(() => {
			const next = track()
			setCurrent((previous) =>
				shouldPublish(previous, next) ? next : previous
			)
		}, 500)
		return () => clearInterval(timer)
	}, [track])
	return (
		<div className="preview">
			<div className="overlay">
				<NowPlaying
					key={current?.id}
					track={current ?? sample}
					appearance={appearance}
				/>
			</div>
			<div className="caption">
				<span>{current ? 'Live preview' : 'Sample preview'}</span>
				<span>480 × 120 px</span>
			</div>
		</div>
	)
}

export function Settings({
	status,
	appearance,
	pairing,
	track,
	broadcast,
	dashboard,
	update,
}: Controls) {
	const connected = status === 'Connected'
	const enabled =
		connected || status === 'Connecting' || status === 'Reconnecting'
	const change = (patch: Partial<Appearance>) =>
		update({ ...appearance, ...patch })
	return (
		<div className="settings">
			<div className="broadcast">
				<label htmlFor="bc-enable">Broadcast now playing</label>
				<output className="status" data-status={status}>
					{status}
				</output>
				<input
					id="bc-enable"
					className="switch"
					type="checkbox"
					role="switch"
					aria-checked={enabled}
					checked={enabled}
					onChange={() => {
						broadcast(!enabled)
					}}
				/>
			</div>
			<Preview track={track} appearance={appearance} />
			<div className="section">
				<h2>Appearance</h2>
				<button className="link" onClick={() => update(defaults)}>
					Restore defaults
				</button>
			</div>
			<fieldset className="themes" aria-label="Theme">
				{themes.map((theme) => (
					<button
						key={theme}
						aria-pressed={appearance.theme === theme}
						onClick={() => change({ theme })}
					>
						{theme}
					</button>
				))}
			</fieldset>
			<div className="line">
				<span>Accent</span>
				<fieldset className="colors" aria-label="Accent color">
					<button
						className="auto"
						aria-pressed={!appearance.accent}
						onClick={() => change({ accent: null })}
					>
						Auto
					</button>
					{['#b8f57a', '#ffbc73', '#ff8ca6', '#ae9fff', '#78dfff'].map(
						(color) => (
							<button
								className="swatch"
								aria-label={color}
								key={color}
								style={{ background: color }}
								aria-pressed={appearance.accent === color}
								onClick={() => change({ accent: color })}
							/>
						)
					)}
					<label className="custom">
						Custom
						<input
							type="color"
							aria-label="Custom accent"
							title="Custom accent"
							value={appearance.accent ?? '#ffffff'}
							onInput={(event) => change({ accent: event.currentTarget.value })}
						/>
					</label>
				</fieldset>
			</div>
			<div className="line">
				<label>
					<input
						type="checkbox"
						checked={appearance.artwork}
						onChange={() => change({ artwork: !appearance.artwork })}
					/>
					Album cover
				</label>
				<label>
					<input
						type="checkbox"
						checked={appearance.progress}
						onChange={() => change({ progress: !appearance.progress })}
					/>
					Progress bar
				</label>
			</div>
			<label className="line">
				Hide when paused
				<select
					value={appearance.hideAfter}
					onChange={(event) =>
						change({
							hideAfter:
								delays.find(
									(delay) => String(delay) === event.currentTarget.value
								) ?? defaults.hideAfter,
						})
					}
				>
					{delays.map((delay) => (
						<option key={delay} value={delay}>
							{delay ? 'After ' + delay + ' seconds' : 'Never'}
						</option>
					))}
				</select>
			</label>
			<div className="actions">
				<span>
					{connected
						? 'Manage your private OBS URL in the dashboard.'
						: 'Turn on broadcasting to pair a browser.'}
				</span>
				<button
					className="primary"
					disabled={!connected || pairing}
					onClick={dashboard}
				>
					{pairing ? 'Pairing…' : 'Open Dashboard'}
				</button>
			</div>
		</div>
	)
}
