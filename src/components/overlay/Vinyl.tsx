import { useLayoutEffect } from 'react'
import {
	animate,
	motion,
	useMotionValue,
	useTransform,
	type MotionValue,
} from 'motion/react'
import type { useVinyl } from './use-vinyl'

const slideTransition = {
	duration: 0.36,
	ease: [0.4, 0, 0.2, 1] as const,
}

export function Vinyl({
	record,
	reduced,
	enabled,
	artwork,
	rotation,
}: {
	record: ReturnType<typeof useVinyl>
	reduced: boolean
	enabled: boolean
	artwork: boolean
	rotation?: MotionValue<number>
}) {
	const {
		state: { phase, cover, previous },
		dispatch,
	} = record
	const localAngle = useMotionValue(0)
	const angle = rotation ?? localAngle
	const slide = useMotionValue(0)
	const sleeve = useMotionValue(artwork ? 1 : 0)
	// Either item takes one slot. When both are visible the disc adds half a slot.
	const size = useTransform(() => 1 - (1 - sleeve.get()) * (1 - slide.get()))
	const extension = useTransform(() => (sleeve.get() * slide.get()) / 2)
	const marginRight = useTransform(
		() =>
			`calc(var(--cover-width) * ${extension.get()} + (var(--cover-width) + var(--cover-gap)) * ${size.get() - 1})`
	)
	const discOrigin = useTransform(sleeve, [0, 1], [0.5, 0])
	const x = useTransform(() => `${extension.get() * 100}%`)

	useLayoutEffect(() => {
		const target = artwork ? 1 : 0
		if (reduced || sleeve.get() === target) {
			sleeve.set(target)
			return
		}
		const movement = animate(sleeve, target, slideTransition)
		return () => movement.stop()
	}, [artwork, reduced, sleeve])

	useLayoutEffect(() => {
		if (phase === 'playing' && !reduced) {
			const spin = animate(angle, angle.get() + 360, {
				duration: 5,
				ease: 'linear',
				repeat: Infinity,
			})
			return () => spin.stop()
		}
		if (phase !== 'extending' && phase !== 'retracting') return
		const movement = animate(slide, phase === 'extending' ? 1 : 0, {
			...slideTransition,
			duration: reduced ? 0 : slideTransition.duration,
			onComplete: () => dispatch({ type: 'finished', phase }),
		})
		return () => movement.stop()
	}, [phase, reduced, angle, slide, dispatch])

	const intro = phase === 'intro'
	const changing = phase === 'changing'
	const visible =
		phase === 'extending' || phase === 'playing' || phase === 'retracting'
	return (
		<motion.div
			style={{ marginRight }}
			className="vinyl-slot"
			data-phase={phase}
			aria-hidden="true"
		>
			{cover && visible && (
				<motion.div
					className="vinyl-slide"
					style={{ x, scale: size, opacity: size, originX: discOrigin }}
				>
					<motion.div className="vinyl-disc" style={{ rotate: angle }}>
						<img
							className="vinyl-label"
							src={cover.src}
							crossOrigin="anonymous"
							referrerPolicy="no-referrer"
							alt=""
						/>
					</motion.div>
				</motion.div>
			)}
			<motion.div
				className="sleeve"
				initial={false}
				animate={{ originX: enabled ? 0 : 0.5 }}
				transition={reduced ? { duration: 0 } : slideTransition}
				style={{ scale: sleeve, opacity: sleeve }}
			>
				{!cover ? (
					<svg
						aria-hidden="true"
						width="46"
						height="46"
						viewBox="0 0 48 48"
						fill="none"
						stroke="currentColor"
						strokeWidth="3"
					>
						<circle cx="24" cy="24" r="20" />
						<circle cx="24" cy="24" r="6" />
						<path
							d="M10 24a14 14 0 0 1 14-14m14 14a14 14 0 0 1-14 14"
							strokeLinecap="round"
						/>
					</svg>
				) : (
					<>
						{!intro && (
							<img
								className="visible-cover"
								src={cover.src}
								alt=""
								crossOrigin="anonymous"
								referrerPolicy="no-referrer"
							/>
						)}
						{(intro || changing) && (
							<motion.img
								key={cover.src}
								className="visible-cover"
								src={previous?.src ?? cover.src}
								crossOrigin="anonymous"
								referrerPolicy="no-referrer"
								alt=""
								initial={
									intro
										? { scale: 1.2, filter: 'brightness(0.5)' }
										: { y: '0%', scale: 1, opacity: 1 }
								}
								animate={
									intro
										? { scale: 1, filter: 'brightness(1)' }
										: { y: '-22%', scale: 0.9, opacity: 0 }
								}
								transition={{
									duration:
										reduced || !artwork || !enabled ? 0 : intro ? 0.36 : 0.48,
									ease: intro ? 'easeOut' : 'easeInOut',
								}}
								onAnimationComplete={() =>
									dispatch({ type: 'finished', phase })
								}
							/>
						)}
					</>
				)}
			</motion.div>
		</motion.div>
	)
}
