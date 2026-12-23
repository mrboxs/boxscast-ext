import {
	Jacket,
	Labels,
	Meter,
	RecordDisc,
	type Layout,
} from '../../components/elements'

const red = 'var(--deep,#922740)',
	cherry = 'var(--strong,#ed365f)',
	navy = '#25204a',
	aqua = 'var(--bright,#89f3ff)',
	jet = '#161419',
	acid = 'var(--bright,#d0ff3b)',
	leaf = '#244f3a'
const heart = 'M0 9C-22-4-6-15 0-6 6-15 22-4 0 9Z'
const star = 'M0-20 6-7 21-6 10 5 13 20 0 12-13 20-10 5-21-6-6-7Z'

function Decal({
	d,
	fill,
	stroke,
}: {
	d: string
	fill: string
	stroke: string
}) {
	return (
		<g fill={fill} strokeLinejoin="round">
			<path d={d} stroke="white" strokeWidth="10" />
			<path d={d} stroke={stroke} strokeWidth="2.8" />
		</g>
	)
}

function Flower() {
	return (
		<g fill="white" stroke={leaf} strokeWidth="1.6">
			{[0, 60, 120, 180, 240, 300].map((a) => (
				<circle key={a} cy="-9" r="6" transform={`rotate(${a})`} />
			))}
			<circle r="9" stroke="none" />
			<circle r="5" fill="var(--strong,#ffca3f)" />
		</g>
	)
}

function Spark({ x, y, color }: { x: number; y: number; color: string }) {
	return (
		<path
			transform={`translate(${x} ${y})`}
			d="M0-11Q2-2 10 0Q2 2 0 11Q-2 2-10 0Q-2-2 0-11Z"
			fill="#ffda69"
			stroke={color}
			strokeWidth="2"
		/>
	)
}

function Sleep({ x, y }: { x: number; y: number }) {
	return (
		<g
			transform={`translate(${x} ${y}) rotate(9)`}
			fill="white"
			stroke={navy}
			strokeWidth="3"
			paintOrder="stroke"
			fontWeight="850"
		>
			<text fontSize="19">Z</text>
			<text x="-10" y="9" fontSize="13">
				z
			</text>
		</g>
	)
}

function Face({
	playing,
	color,
	blush,
}: {
	playing: boolean
	color: string
	blush: string
}) {
	return (
		<g fill={color} strokeLinecap="round">
			{playing ? (
				<>
					<circle cx="-12" r="3.2" />
					<circle cx="12" r="3.2" />
					<path
						d="M-4 3Q0 10 4 3"
						stroke={color}
						strokeWidth="2.6"
						fill="none"
					/>
				</>
			) : (
				<>
					<path
						d="M-17 0q5 6 10 0m14 0q5 6 10 0"
						fill="none"
						stroke={color}
						strokeWidth="2.8"
					/>
					<circle cy="8" r="2.8" />
				</>
			)}
			<ellipse cx="-18" cy="6" rx="5" ry="3" fill={blush} />
			<ellipse cx="18" cy="6" rx="5" ry="3" fill={blush} />
		</g>
	)
}

function Berry({ layout }: { layout: Layout }) {
	const { id, playing } = layout
	return (
		<>
			<pattern id={id} width="22" height="22" patternUnits="userSpaceOnUse">
				<rect width="22" height="22" fill="var(--paper,#fff2e8)" />
				<path
					d="M0 5.5h22M5.5 0v22"
					stroke="var(--strong,#ff647d)"
					strokeWidth="11"
					opacity=".19"
				/>
			</pattern>
			<Decal
				d="M12 49Q12 14 51 14H389Q450 12 450 57Q450 105 395 105H51Q12 105 12 69Z"
				fill={`url(#${id})`}
				stroke={red}
			/>
			<g className="bob">
				<g transform="translate(422 66) rotate(12)">
					<Decal
						d="M0-26C-53-39-45 9-12 35Q0 46 12 35C45 9 53-39 0-26Z"
						fill="#ff5c70"
						stroke="#882139"
					/>
					<path
						d="M-9-29Q-25-31-30-22Q-20-17-11-20L-14-10Q-5-10 2-19Q11-12 20-14L15-23L28-26Q19-35 6-31L9-43L0-44L-3-32Z"
						fill="#b6df7a"
						stroke="#69364a"
						strokeWidth="2.8"
					/>
					<Face playing={playing} color="#622139" blush="#ffb29e" />
					<path
						d="M-27-10v2M26-10v2M-17 17v2M0 25v2M16 17v2M-2-9v2"
						stroke="#ffe295"
						strokeWidth="3"
					/>
				</g>
			</g>
			{playing ? (
				<path
					d={heart}
					transform="translate(462 23) rotate(18)"
					fill={cherry}
					stroke="white"
					strokeWidth="2.5"
				/>
			) : (
				<Sleep x={459} y={32} />
			)}
			<Spark x={370} y={30} color={red} />
		</>
	)
}

function Space({ playing }: { playing: boolean }) {
	return (
		<>
			<Decal
				d="M47 15Q234 2 419 16Q465 20 458 64Q455 102 417 103Q215 117 45 102Q8 99 10 59Q10 21 47 15Z"
				fill="var(--shade,#322958)"
				stroke={navy}
			/>
			{Array.from({ length: 23 }, (_, i) => 24 + i * 19).map((x) => (
				<circle
					key={x}
					cx={x}
					cy={17 + ((x * 19) % 83)}
					r={1 + (x % 2)}
					fill="#e3c8ff"
					opacity=".44"
				/>
			))}
			<g className="bob">
				<g
					transform="translate(424 59) rotate(9)"
					stroke={navy}
					strokeWidth="3"
				>
					<rect
						x="-25"
						y="22"
						width="50"
						height="26"
						rx="13"
						fill="var(--mid,#c1aaff)"
						stroke="white"
						strokeWidth="7"
					/>
					<circle r="40" stroke="white" strokeWidth="12" />
					<circle r="40" fill="var(--bright,#99dcff)" />
					<path
						d="M-28-2L-25-23Q-24-27-20-24L-9-15Q0-18 8-15L21-25Q25-27 26-22L28-4Q37 25 0 25Q-35 24-28-2Z"
						fill="#fff6ec"
					/>
					<g transform="translate(0 2)" stroke="none">
						<Face playing={playing} color={navy} blush="#ff9cc6" />
					</g>
					<path
						d="M-22-17l6 5-7 2M22-17l-6 5 7 2"
						stroke="none"
						fill="#f794be"
					/>
					<path
						d="M-17-28Q-8-35 6-33"
						stroke="white"
						strokeWidth="4"
						fill="none"
					/>
					<circle cx="-22" cy="31" r="9" fill="white" />
					<circle cx="22" cy="31" r="9" fill="white" />
					{!playing && <Sleep x={27} y={-18} />}
				</g>
			</g>
			<g className="twinkle">
				<Spark x={375} y={23} color="white" />
				<Spark x={457} y={91} color="white" />
			</g>
		</>
	)
}

function Tape({ layout, x }: { layout: Layout; x: number }) {
	const y = layout.progress ? 19 : 24
	return (
		<>
			<Decal
				d="M30 28L423 10L413 23L454 26L449 39L465 59L451 70L460 92L408 94L404 104L40 108L11 97Z"
				fill={jet}
				stroke={jet}
			/>
			<pattern
				id={layout.id}
				width="20"
				height="20"
				patternUnits="userSpaceOnUse"
			>
				<path fill={jet} d="M0 0h10v10H0ZM10 10h10v10H10Z" />
			</pattern>
			<g transform={`rotate(-2 240 50) translate(0 ${y - 19})`}>
				<rect x={x - 18} y="20" width={444 - x} height="45" fill={acid} />
				<rect
					x="390"
					y="20"
					width="36"
					height="45"
					fill={`url(#${layout.id})`}
				/>
				<rect
					x={x - 2}
					y="68"
					width={314 - x}
					height="24"
					fill="var(--paper,#fffaf0)"
				/>
			</g>
			<g className="rock">
				<g transform="translate(427 62) rotate(-14)">
					<circle r="40" fill="#ff733f" stroke="white" strokeWidth="9" />
					<circle r="39" fill="#ff733f" stroke={jet} strokeWidth="3" />
					<path
						d={
							layout.playing
								? 'M-24 3Q-20 26 2 25Q22 25 25 3M-28 6l8-4m41 0 8 4M-19-17l12 12m-12 0 12-12M7-17l12 12M7-5l12-12'
								: 'M-22-7h15m14 0h15m-30 24h16'
						}
						fill="none"
						stroke={jet}
						strokeWidth="4"
					/>
				</g>
			</g>
		</>
	)
}

function Matcha({ playing }: { playing: boolean }) {
	return (
		<>
			<Decal
				d="M15 42Q8 12 40 15Q69 8 92 17Q118 6 140 16Q165 6 189 16Q214 6 239 16Q264 6 289 16Q314 6 339 16Q364 6 389 16Q435 7 447 43L452 82Q443 111 401 102Q377 115 351 104Q329 114 304 104Q279 114 254 104Q229 114 204 104Q179 114 154 104Q129 114 104 104Q79 114 54 104Q15 115 15 82Z"
				fill="var(--paper,#fff9d9)"
				stroke={leaf}
			/>
			<g transform="translate(418 66) rotate(-6)">
				<Decal
					d="M-40-8C-45-43-16-52-5-32H7C17-52 45-42 40-8C65 29 26 36 0 36S-65 29-40-8Z"
					fill="#c5ec91"
					stroke={leaf}
				/>
				{playing &&
					[-23, 23].map((x) => (
						<g key={x}>
							<circle
								cx={x}
								cy="-23"
								r="10"
								fill="white"
								stroke={leaf}
								strokeWidth="2.5"
							/>
							<circle cx={x + 1} cy="-22" r="5" fill={leaf} />
							<circle cx={x + 2} cy="-24" r="1.4" fill="white" />
						</g>
					))}
				<path
					d={
						playing
							? 'M-13-3Q-8 5 0-2Q8 5 13-3'
							: 'M-31-23q8 9 16 0m30 0q8 9 16 0M-9-2Q0 6 9-2'
					}
					fill="none"
					stroke={leaf}
					strokeWidth="3"
				/>
				<ellipse cx="-28" cy="-2" rx="7" ry="4" fill="#ffa793" />
				<ellipse cx="28" cy="-2" rx="7" ry="4" fill="#ffa793" />
				<path d="M-32 27Q0 1 32 27Q0 43-32 27Z" fill="#fff7c7" />
			</g>
			<g className="bob">
				<g transform="translate(445 27) scale(1.17)">
					<Flower />
				</g>
			</g>
			{!playing && <Sleep x={390} y={24} />}
			<Spark x={357} y={47} color={leaf} />
		</>
	)
}

function StickerCover({ layout, edge }: { layout: Layout; edge: string }) {
	const { id, theme, cover } = layout
	const angle = theme === 'Mixtape' ? 6 : theme === 'Matcha' ? 4 : -8
	return (
		<Jacket layout={layout} x={59} y={60}>
			{theme === 'Space Cat' ? (
				<g transform="translate(60 60) rotate(-9)">
					<circle
						r="48"
						fill="var(--mid,#c1aaff)"
						stroke="white"
						strokeWidth="5"
					/>
					<clipPath id={id}>
						<circle r="43" />
					</clipPath>
					{cover && (
						<image
							crossOrigin="anonymous"
							clipPath={`url(#${id})`}
							x="-43"
							y="-43"
							width="86"
							height="86"
							href={cover.src}
						/>
					)}
					<path
						d="M-43 1C-88 42 36 15 56-17Q60-25 44-21"
						stroke={aqua}
						strokeWidth="5"
						fill="none"
					/>
					<Spark x={39} y={-31} color={navy} />
				</g>
			) : (
				<>
					<g transform={`rotate(${angle} 59 60)`}>
						<rect
							x="13"
							y="14"
							width="92"
							height="92"
							fill="white"
							rx="7"
							stroke="white"
							strokeWidth="5"
						/>
						{cover && (
							<image
								crossOrigin="anonymous"
								x="16"
								y="17"
								width="86"
								height="86"
								href={cover.src}
							/>
						)}
						<rect
							x="16"
							y="17"
							width="86"
							height="86"
							rx="4"
							fill="none"
							stroke={edge}
							strokeWidth="3"
						/>
					</g>
					{theme === 'Berry Pop' && (
						<>
							<path
								d={heart}
								transform="translate(98 96) scale(1.35) rotate(-16)"
								fill={cherry}
								stroke="white"
								strokeWidth="2.5"
							/>
							<path
								d="M31 21L76 11"
								stroke="var(--mid,#f48e9c)"
								strokeWidth="12"
							/>
							<path
								d="M33 21L76 11"
								stroke="white"
								strokeDasharray="1 7"
								strokeWidth="3"
							/>
						</>
					)}
					{theme === 'Matcha' && (
						<>
							<g transform="translate(25 92) scale(1.35)">
								<Flower />
							</g>
							<g transform="translate(95 21) scale(.88)">
								<Flower />
							</g>
						</>
					)}
				</>
			)}
		</Jacket>
	)
}

export function Sticker(layout: Layout) {
	const { theme, playing, progress, track, paired, empty } = layout
	const berry = theme === 'Berry Pop',
		space = theme === 'Space Cat',
		tape = theme === 'Mixtape'
	const edge = berry ? red : space ? navy : tape ? jet : leaf
	const tint = berry ? cherry : space ? aqua : tape ? '#ff733f' : '#c5ec91'
	const color = berry
		? cherry
		: space
			? aqua
			: tape
				? acid
				: 'var(--deep,#244f3a)'
	const x = empty ? 44 : paired ? 139 : space ? 125 : 116
	const end = tape ? 382 : space ? 367 : 361
	const y = tape ? 98 : 88
	const width = end - x - 4
	return (
		<>
			{berry ? (
				<Berry layout={layout} />
			) : space ? (
				<Space playing={playing} />
			) : tape ? (
				<Tape layout={layout} x={x} />
			) : (
				<Matcha playing={playing} />
			)}
			<RecordDisc
				layout={layout}
				x={59}
				y={60}
				size={86}
				edge={edge}
				tint={tint}
			/>
			<StickerCover layout={layout} edge={edge} />
			{tape && (
				<g transform="translate(17 27) rotate(9)">
					<Decal
						d="M6-17L19-17L8-3L18-3L-5 20L1 3H-9Z"
						fill="#ff7038"
						stroke={jet}
					/>
				</g>
			)}
			<g transform={tape ? 'rotate(-2 240 50)' : undefined}>
				<Labels
					layout={layout}
					x={x}
					end={tape ? 387 : end}
					artistEnd={tape ? 309 : 334}
					top={tape ? 24 : 17}
				/>
			</g>
			{!playing && (
				<path
					transform={`translate(${tape ? 366 : 342} ${tape ? 69 : progress ? 59 : 67})`}
					d="M0 0h5v15H0ZM9 0h5v15H9Z"
					fill={tape ? acid : space ? aqua : edge}
				/>
			)}
			{progress && (
				<Meter track={track}>
					{(fraction, elapsed) => (
						<>
							{tape && (
								<text
									x="359"
									y="83"
									textAnchor="end"
									fontSize="14"
									fontWeight="750"
									fill="white"
								>
									{elapsed}
								</text>
							)}
							<g transform={`translate(${x + 4} ${y})`}>
								<rect
									y={berry ? -4 : -2}
									width={width}
									height={berry ? 8 : 4}
									fill={
										berry
											? 'white'
											: tape
												? 'var(--shade,#716975)'
												: space
													? 'var(--muted-ink,#786aa9)'
													: 'var(--pale,#c2d29b)'
									}
									rx="3"
									stroke={berry ? red : 'none'}
									strokeWidth="2"
								/>
								<rect
									y={berry ? -3 : -2}
									width={width * fraction}
									height={berry ? 6 : 4}
									fill={color}
									rx="2"
								/>
								<g transform={`translate(${width * fraction} 0)`}>
									{berry ? (
										<path
											d={heart}
											fill={cherry}
											stroke={red}
											strokeWidth="2"
										/>
									) : space ? (
										<path
											d={star}
											transform="scale(.52) rotate(12)"
											fill="#ffe66c"
											stroke="white"
											strokeWidth="2"
										/>
									) : tape ? (
										<rect x="-4" y="-6" width="8" height="12" fill="#fa6336" />
									) : (
										<g transform="scale(.82)">
											<Flower />
										</g>
									)}
								</g>
							</g>
						</>
					)}
				</Meter>
			)}
		</>
	)
}
