import { AnimatePresence, motion, useReducedMotion } from 'motion/react'

const transition = {
	type: 'spring',
	stiffness: 280,
	damping: 18,
	mass: 0.3,
} as const

type Direction = 'up' | 'down'

function Digit({ digit, direction }: { digit: string; direction: Direction }) {
	return (
		<span className="inline-grid overflow-hidden">
			<AnimatePresence initial={false}>
				<motion.span
					key={digit}
					className="col-start-1 row-start-1"
					initial={{ y: direction === 'up' ? '100%' : '-100%' }}
					animate={{ y: '0%' }}
					exit={{ y: direction === 'up' ? '-100%' : '100%' }}
					transition={transition}
				>
					{digit}
				</motion.span>
			</AnimatePresence>
		</span>
	)
}

type SlidingNumberProps = {
	value: number
	direction?: Direction
	padStart?: boolean
	decimalSeparator?: string
}

export function SlidingNumber({
	value,
	direction = 'up',
	padStart = false,
	decimalSeparator = '.',
}: SlidingNumberProps) {
	const reduced = useReducedMotion()
	const [whole, fraction = ''] = Math.abs(value).toString().split('.')
	const integer = padStart ? whole.padStart(2, '0') : whole
	const text =
		(value < 0 ? '-' : '') +
		integer +
		(fraction ? decimalSeparator + fraction : '')
	if (reduced) return <span className="tabular-nums">{text}</span>

	const digits = Array.from(integer, (digit, i) => ({
		digit,
		place: integer.length - i,
	}))
	const decimals = Array.from(fraction, (digit, i) => ({
		digit,
		place: -(i + 1),
	}))

	return (
		<span className="inline-flex tabular-nums">
			<span className="sr-only">{text}</span>
			<span aria-hidden="true" className="inline-flex">
				{value < 0 && '-'}
				{digits.map(({ digit, place }) => (
					<Digit key={place} digit={digit} direction={direction} />
				))}
				{fraction && decimalSeparator}
				{decimals.map(({ digit, place }) => (
					<Digit key={place} digit={digit} direction={direction} />
				))}
			</span>
		</span>
	)
}
