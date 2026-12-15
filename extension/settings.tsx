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
	rotating: boolean
	track: () => Track | null
	broadcast: (enable: boolean) => void
	copy: () => Promise<void>
	reset: () => void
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
	rotating,
	track,
	broadcast,
	copy,
	reset,
	update,
}: Controls) {
	const [confirm, setConfirm] = useState(false)
	const [feedback, setFeedback] = useState('')
	const connected = status === 'Connected'
	const enabled =
		connected || status === 'Connecting' || status === 'Reconnecting'
	const change = (patch: Partial<Appearance>) =>
		update({ ...appearance, ...patch })
	useEffect(() => {
		if (!feedback) return
		const timer = setTimeout(() => setFeedback(''), 2400)
		return () => clearTimeout(timer)
	}, [feedback])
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
						setConfirm(false)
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
			{confirm && connected ? (
				<div className="actions">
					<span>Reset URL? Current viewers will disconnect.</span>
					<button className="link" onClick={() => setConfirm(false)}>
						Cancel
					</button>
					<button
						className="danger"
						onClick={() => {
							setConfirm(false)
							setFeedback('')
							reset()
						}}
					>
						Reset URL
					</button>
				</div>
			) : (
				<div className="actions">
					<span>
						{connected
							? 'Keep the OBS URL private.'
							: enabled
								? 'Waiting for the server…'
								: 'Turn on broadcasting to get an OBS URL.'}
					</span>
					<button
						className="link"
						disabled={!connected || rotating}
						onClick={() => setConfirm(true)}
					>
						Reset URL
					</button>
					<button
						className="primary"
						disabled={!connected || rotating}
						onClick={() => {
							void copy().then(
								() => setFeedback('Copied!'),
								() => setFeedback('Copy failed')
							)
						}}
					>
						{rotating ? 'Resetting…' : feedback || 'Copy OBS URL'}
					</button>
				</div>
			)}
		</div>
	)
}
