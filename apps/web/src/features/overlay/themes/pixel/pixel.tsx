import {
	Jacket,
	Labels,
	Meter,
	RecordDisc,
	type Layout,
} from '../../components/elements'

const lcd = '#243c22',
	night = '#151333',
	gold = '#f2bd5d',
	shadow = '#201625',
	moss = 'var(--ink,#254636)'

function panel(
	x: number,
	y: number,
	w: number,
	h: number,
	fill: string,
	n = 4
) {
	return (
		<path
			d={`M${x + n} ${y}h${w - 2 * n}v${n}h${n}v${h - 2 * n}h-${n}v${n}h-${w - 2 * n}v-${n}h-${n}v-${h - 2 * n}h${n}Z`}
			fill={fill}
		/>
	)
}

// Coalesce pixels of each colour into one path per sprite.
function sprite(rows: Array<string>, colors: Record<string, string>) {
	return Object.entries(colors).map(([key, fill]) => (
		<path
			key={key}
			fill={fill}
			d={rows
				.map((row, y) =>
					Array.from(row, (ch, x) =>
						ch === key ? `M${x} ${y}h1v1h-1Z` : ''
					).join('')
				)
				.join('')}
		/>
	))
}
const fur = { k: '#643936', w: '#fffbee', p: '#ff91a3' }
const bunny = sprite(
	[
		'...kk...kk.....',
		'..kwwk.kwwk....',
		'..kwpkwkwpk....',
		'..kwpkwkwpk....',
		'..kwwwwwwwk....',
		'.kwwwwwwwwwk...',
		'.kwwwwkwwwkwk..',
		'kwwwwwkwwwkwk..',
		'kwwppwwwwwwwk..',
		'kwwwwwwwwwwk...',
		'.kwwwwwwwwk....',
		'..kkkkkkkk.....',
	],
	fur
)
const sleeping = sprite(
	[
		'...kkkk..kkkk..',
		'..kwwwwkkwwwk..',
		'..kkwwwwwwkk...',
		'..kwwwwwwwwwk..',
		'.kwwwwwwwwwwwk.',
		'kwwwwkkwwkkwwk.',
		'kwwppwwwwwwwpk.',
		'kwwwwwwwwwwwk..',
		'.kkkkkkkkkkk...',
	],
	fur
)
const carrot = sprite(
	[
		'.....g.g',
		'....gggg',
		'..kkkg..',
		'.koook..',
		'.kyook..',
		'koook...',
		'kykk....',
		'kk......',
	],
	{ o: '#ff874f', k: '#813e23', g: '#4b932e', y: '#ffc958' }
)
const sword = sprite(
	[
		'.............kkk',
		'............kwwk',
		'...........kwbsk',
		'..........kwbsk.',
		'.........kwbsk..',
		'........kwbsk...',
		'.......kwbsk....',
		'..kk..kwbsk.....',
		'..kgkkwbsk......',
		'...kgkgsk.......',
		'...kkcgkk.......',
		'..kbkkggk.......',
		'.kbk..kk........',
		'kgk.............',
		'kk..............',
	],
	{ k: shadow, b: '#91cfff', w: '#ecffff', s: '#6587af', g: gold, c: '#31e4de' }
)

function Gem() {
	return (
		<>
			<path
				d="M-4-12H4V-8H8V-4H12V4H8V8H4V12H-4V8H-8V4H-12V-4H-8V-8H-4Z"
				fill={shadow}
			/>
			<path
				d="M-3-9H3V-6H6V-3H9V3H6V6H3V9H-3V6H-6V3H-9V-3H-6V-6H-3Z"
				fill="var(--strong,#14b9ac)"
			/>
			<path fill="var(--pale,#9affdb)" d="M-3-6h6v6h-6ZM-6-3h3v6h-3Z" />
		</>
	)
}
function Dungeon({ playing }: { playing: boolean }) {
	return (
		<>
			{panel(5, 6, 470, 108, shadow, 8)}
			{panel(8, 9, 464, 102, '#a46146', 6)}
			{panel(10, 10, 460, 97, gold, 6)}
			{panel(14, 14, 452, 89, shadow)}
			{panel(17, 17, 446, 83, 'var(--ink,#392c44)')}
			<rect x="18" y="18" width="444" height="3" fill="var(--shade,#58405e)" />
			{playing ? (
				<>
					<g transform="translate(401 22) scale(3.2)">{sword}</g>
					<g className="pulse">
						{[417, 439].map((x) => (
							<g key={x} transform={`translate(${x} 74) scale(2)`}>
								<path
									fill="#fc5d85"
									d="M1 1h3v1h1V1h3v1h1v3H8v1H7v1H6v1H5v1H4V8H3V7H2V6H1V5H0V2h1Z"
								/>
								<path fill="#ffccce" d="M1 2h2v1H2v1H1Z" />
							</g>
						))}
					</g>
				</>
			) : (
				<g transform="translate(410 27)">
					<path
						d="M0 0H36V29H32V35H27V39H22V43H14V39H9V35H4V29H0Z"
						fill={gold}
					/>
					<path
						d="M4 4H32V27H28V32H23V35H19V38H17V35H13V32H8V27H4Z"
						fill="var(--shade,#306279)"
					/>
					<path fill="#fff3c3" d="M11 10h5v16h-5ZM20 10h5v16h-5Z" />
					<text
						x="18"
						y="61"
						fontSize="18"
						textAnchor="middle"
						fill="var(--bright,#ffdf87)"
					>
						REST
					</text>
				</g>
			)}
			{['13 14', '467 14', '13 106', '467 106'].map((pos) => (
				<g key={pos} transform={`translate(${pos})`}>
					<Gem />
				</g>
			))}
		</>
	)
}

function Pocket({
	playing,
	progress,
}: {
	playing: boolean
	progress: boolean
}) {
	return (
		<>
			{panel(0, 2, 480, 116, '#201932', 12)}
			{panel(4, 6, 472, 108, 'var(--muted-ink,#9995af)', 9)}
			{panel(4, 6, 472, 102, 'var(--mid,#dddbe3)', 9)}
			{panel(9, 10, 462, 94, 'var(--pale,#eae8e7)', 7)}
			{panel(68, 12, 341, 90, '#625e79', 6)}
			<rect x="76" y="19" width="325" height="76" fill="#162817" />
			<rect x="79" y="22" width="319" height="70" fill="#b7cf74" />
			<g transform={progress ? undefined : 'translate(0 10)'}>
				{playing ? (
					[352, 359, 366, 373, 380].map((x) => (
						<rect
							key={x}
							className="eq"
							x={x}
							y="55"
							width="4"
							height="16"
							fill={lcd}
							style={{ animationDelay: -x * 0.062 + 's' }}
						/>
					))
				) : (
					<>
						<rect x="354" y="51" width="32" height="21" fill={lcd} />
						<path d="M363 55h5v13h-5ZM373 55h5v13h-5Z" fill="#dbed92" />
					</>
				)}
			</g>
			<path d="M27 39h16v14h14v16H43v14H27V69H13V53H27Z" fill="#201932" />
			<path d="M28 41h13v13h14v3H38V44H28ZM15 55h12v3H15Z" fill="#625975" />
			<circle cx="35" cy="61" r="6" fill="#3c3552" />
			{['429 66', '454 47'].map((pos) => (
				<g key={pos} transform={`translate(${pos})`}>
					<circle r="13" fill="#aaa4b9" />
					<circle cy="-1" r="11" fill="var(--shade,#681950)" />
					<circle cy="-3" r="10" fill="var(--strong,#bd236e)" />
					<rect
						x="-5"
						y="-10"
						width="9"
						height="3"
						fill="var(--bright,#f880aa)"
					/>
				</g>
			))}
			<path
				d="M427 92l4 10m4-10 4 10m4-10 4 10m4-10 4 10m4-10 4 10"
				stroke="#88839b"
				strokeWidth="4"
			/>
			<circle cx="23" cy="23" r="5" fill={playing ? '#408345' : '#c47a13'} />
			<circle cx="22" cy="22" r="2" fill={playing ? '#b8ff8a' : '#ffe679'} />
		</>
	)
}

const buildings = Array.from({ length: 23 }, (_, i) => {
	const h = 11 + ((i * 23) % (i < 16 ? 20 : 32))
	return (
		<g key={i * 21} transform={`translate(${i * 21} ${100 - h})`}>
			<rect width="20" height={h} fill="#252049" />
			<rect x="3" y="-5" width="9" height="6" fill="#252049" />
			{[2, 8, 14, 20].map(
				(y) =>
					y < h - 3 &&
					[3, 9, 15].map((x) => (
						<rect
							key={x + y * 20}
							x={x}
							y={y}
							width="3"
							height="3"
							fill={
								(y / 6 + x / 6 + i) % 3 < 1
									? 'var(--bright,#ffbc85)'
									: 'var(--muted-ink,#695288)'
							}
						/>
					))
			)}
		</g>
	)
})
function NightRail({ id, playing }: { id: string; playing: boolean }) {
	return (
		<>
			<linearGradient id={id} x2="0" y2="1">
				<stop stopColor="#131332" />
				<stop offset=".48" stopColor="var(--shade,#433578)" />
				<stop offset=".73" stopColor="var(--mid,#c46899)" />
				<stop offset="1" stopColor="#ffb073" />
			</linearGradient>
			{panel(0, 1, 480, 118, night, 10)}
			{panel(4, 5, 472, 110, `url(#${id})`, 7)}
			<g className="twinkle" stroke="#ffe2bb" strokeWidth="2">
				<path d="M99 12h8m-4-4v8M376 52h8m-4-4v8M408 31h8m-4-4v8M463 14h8m-4-4v8M309 13h8m-4-4v8" />
				{Array.from({ length: 42 }, (_, i) => (i * 61) % 476).map((x) => (
					<path key={x} d={`M${x} ${7 + ((x * 7) % 10)}h2`} />
				))}
			</g>
			<path
				transform="translate(431 34)"
				d="M-9-22H9V-19H14V-15H18V-10H22V10H18V15H14V19H9V22H-9V19H-14V15H-18V10H-22V-10H-18V-15H-14V-19H-9Z"
				fill="#ffde98"
			/>
			<path d="M421 40h49M391 48h53" stroke="#fc948e" strokeWidth="3" />
			{!playing && <path d="M424 23h5v18h-5ZM433 23h5v18h-5Z" fill={night} />}
			{buildings}
			<rect x="4" y="95" width="472" height="20" fill={night} />
			<path
				d="M8 100h464"
				stroke="#554272"
				strokeWidth="3"
				strokeDasharray="8 4"
			/>
			<path
				d="M15 110h453"
				stroke="#493863"
				strokeWidth="10"
				strokeDasharray="46 8"
			/>
			<rect
				x="5"
				y="93"
				width="470"
				height="2"
				fill="var(--muted-ink,#eea28c)"
			/>
		</>
	)
}

function Train({ x, playing }: { x: number; playing: boolean }) {
	return (
		<g transform={`translate(${x} 93)`}>
			{[-88, -59, -30].map((dx) => (
				<g key={dx} transform={`translate(${dx} -15)`}>
					{panel(0, 0, 28, 16, night, 2)}
					<rect
						x="2"
						y="2"
						width="24"
						height="11"
						fill="var(--bright,#f9a278)"
					/>
					<rect x="2" y="3" width="24" height="6" fill="#fee5b6" />
					<path
						d="M4 6h22"
						stroke="#4b4677"
						strokeDasharray="4 2"
						strokeWidth="5"
					/>
					<rect
						x="2"
						y="10"
						width="24"
						height="2"
						fill="var(--strong,#df5154)"
					/>
				</g>
			))}
			<rect x="-5" y="-8" width="4" height="3" fill="#ffffbd" />
			{!playing && (
				<>
					<rect x="-6" y="-17" width="3" height="6" fill={night} />
					<rect x="-8" y="-22" width="7" height="5" fill="#ff4e65" />
				</>
			)}
		</g>
	)
}

function Farm({ id, playing }: { id: string; playing: boolean }) {
	return (
		<>
			{panel(1, 2, 478, 116, moss, 10)}
			<clipPath id={id}>{panel(5, 6, 470, 108, 'white', 7)}</clipPath>
			<g clipPath={`url(#${id})`}>
				<rect
					x="4"
					y="5"
					width="472"
					height="105"
					fill="var(--paper,#fff5cc)"
				/>
				{[0, 1].map((layer) => (
					<g key={layer}>
						{Array.from({ length: 15 }, (_, i) => (
							<path
								key={33 * i}
								transform={`translate(${i * 33} ${95 + layer * 14 - ((i * 7) % 11)})`}
								d="M0 0v-12h5v-8h9v-6h14v6h8v8h7V0Z"
								fill={
									layer
										? i % 2
											? '#83c557'
											: '#5aae52'
										: i % 2
											? 'var(--pale,#cbe477)'
											: 'var(--bright,#acd964)'
								}
							/>
						))}
						{!layer && (
							<path
								d="M5 85h470"
								stroke="#fff6de"
								strokeWidth="15"
								strokeDasharray="5 20"
							/>
						)}
					</g>
				))}
				<rect x="4" y="95" width="475" height="23" fill="#a55734" />
				<rect x="4" y="92" width="475" height="8" fill={moss} />
				<path
					d="M12 105h468"
					stroke="#d78847"
					strokeWidth="4"
					strokeDasharray="7 10"
				/>
			</g>
			<g transform="translate(400 20) scale(3)">{carrot}</g>
			{playing ? (
				<g transform="translate(438 20) scale(3)">{carrot}</g>
			) : (
				<path d="M443 25h6v18h-6ZM453 25h6v18h-6Z" fill={moss} />
			)}
		</>
	)
}
function Rabbit({ x, playing }: { x: number; playing: boolean }) {
	return (
		<g transform={`translate(${x} 96)`}>
			{playing ? (
				<g className="hop">
					<g transform="translate(-15 -28) scale(2)">{bunny}</g>
				</g>
			) : (
				<>
					<g transform="translate(-15 -22) scale(2)">{sleeping}</g>
					<path
						d="M-8-27h6l-6 6h6M2-35h8l-8 8h8"
						fill="none"
						stroke="#553723"
						strokeWidth="2"
					/>
				</>
			)}
		</g>
	)
}

function Journey({ layout, start }: { layout: Layout; start: number }) {
	const { theme, track, playing, progress } = layout
	const rail = theme === 'Night Rail',
		farm = theme === 'Sunny Farm',
		pocket = theme === 'Pocket'
	if (!progress) {
		if (rail) return <Train x={342} playing={playing} />
		if (farm) return <Rabbit x={396} playing={playing} />
		return null
	}
	return (
		<Meter track={track}>
			{(fraction) => {
				if (rail) {
					const width = Math.round(190 * fraction) * 2
					return (
						<>
							<rect
								x="94"
								y="95"
								width={width}
								height="3"
								fill="var(--bright,#ffd89b)"
							/>
							<Train x={94 + width} playing={playing} />
						</>
					)
				}
				if (farm) {
					const width = Math.round((460 - start) * fraction)
					return (
						<>
							<rect
								x={start}
								y="93"
								width={width}
								height="6"
								fill="var(--bright,#ffe362)"
							/>
							<Rabbit x={start + width} playing={playing} />
						</>
					)
				}
				const step = pocket ? 8 : 11
				const total = Math.floor(((pocket ? 390 : 405) - start) / step)
				const count = Math.round(fraction * total)
				return (
					<g transform={`translate(${start} ${pocket ? 77 : 81})`}>
						{!pocket && (
							<rect
								x="-4"
								y="-3"
								width={total * step + 7}
								height="17"
								fill={shadow}
							/>
						)}
						{Array.from({ length: total }, (_, i) => i * step).map((x) => (
							<rect
								key={x}
								x={x}
								width={step - 2}
								height={pocket ? 8 : 10}
								fill={
									x < count * step
										? pocket
											? lcd
											: 'var(--bright,#35e7c6)'
										: pocket
											? '#91a954'
											: 'var(--shade,#60445e)'
								}
							/>
						))}
						{!pocket && (
							<g transform={`translate(${count * step} 5)`}>
								<Gem />
							</g>
						)}
					</g>
				)
			}}
		</Meter>
	)
}

export function Pixel(layout: Layout) {
	const { theme, paired, empty, playing, id, progress, cover } = layout
	const pocket = theme === 'Pocket',
		rail = theme === 'Night Rail',
		farm = theme === 'Sunny Farm'
	const x = pocket ? 114 : rail || farm ? 51 : 64
	const y = pocket ? 57 : rail ? 48 : farm ? 51 : 60
	const size = pocket ? 57 : rail ? 67 : farm ? 71 : 74
	const edge = pocket ? lcd : rail ? '#ffd89b' : farm ? moss : gold
	const start = empty
		? pocket
			? 92
			: rail || farm
				? 26
				: 40
		: x + (paired ? 72 : 52) - (pocket ? 14 : 0)
	const end = pocket ? 394 : rail || farm ? 386 : 400
	return (
		<>
			{pocket ? (
				<Pocket playing={playing} progress={progress} />
			) : rail ? (
				<NightRail id={id} playing={playing} />
			) : farm ? (
				<Farm id={id} playing={playing} />
			) : (
				<Dungeon playing={playing} />
			)}
			<RecordDisc
				layout={layout}
				x={x}
				y={y}
				size={size}
				edge={edge}
				tint={farm ? '#ffe362' : rail ? '#ffd4a6' : '#7affc3'}
				pixel
			/>
			<Jacket layout={layout} x={x} y={y}>
				<g transform={`translate(${x} ${y})`}>
					{pocket && (
						<rect x="-30" y="-30" width="60" height="60" fill="#b7cf74" />
					)}
					{!pocket &&
						panel(
							-37,
							-37,
							74,
							74,
							rail ? night : farm ? 'var(--deep,#744935)' : gold
						)}
					{cover && (
						<image
							width={pocket ? 60 : 64}
							height={pocket ? 60 : 64}
							x={pocket ? -30 : -32}
							y={pocket ? -30 : -32}
							href={cover.pixel}
							style={{ imageRendering: 'pixelated' }}
						/>
					)}
				</g>
			</Jacket>
			<Labels
				layout={layout}
				x={start}
				end={end}
				artistEnd={pocket ? 349 : end}
				top={pocket ? 22 : rail ? 14 : farm ? 9 : 19}
			/>
			<Journey layout={layout} start={start} />
		</>
	)
}
