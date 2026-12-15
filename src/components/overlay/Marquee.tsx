import { useEffect, useRef } from 'react'

export function Marquee({ text }: { text: string }) {
	const label = useRef<HTMLSpanElement>(null)
	useEffect(() => {
		const line = label.current
		const frame = line?.parentElement
		if (!line || !frame) return
		const reduced = matchMedia('(prefers-reduced-motion: reduce)')
		let animation: Animation | undefined
		let edges: Animation | undefined
		const measure = () => {
			animation?.cancel()
			edges?.cancel()
			const distance = line.offsetWidth - frame.clientWidth
			if (distance <= 1 || reduced.matches) return
			// Hold both ends long enough to read before reversing.
			const duration = 3600 + (distance / 32) * 1000
			const hold = 1800 / duration
			const timing: KeyframeAnimationOptions = {
				duration,
				iterations: Infinity,
				direction: 'alternate',
			}
			const fade = Math.min(14, distance / 2)
			const edgeTime = ((fade / 32) * 1000) / duration
			const start =
				'linear-gradient(90deg, black, black calc(100% - ' +
				fade +
				'px), transparent)'
			const middle =
				'linear-gradient(90deg,transparent, black ' +
				fade +
				'px,black calc(100% - ' +
				fade +
				'px),transparent)'
			const end =
				'linear-gradient(90deg,transparent,black ' + fade + 'px,black)'
			edges = frame.animate(
				[
					{ maskImage: start, offset: 0, easing: 'steps(1, end)' },
					{
						maskImage: middle,
						offset: hold + edgeTime,
						easing: 'steps(1, end)',
					},
					{ maskImage: end, offset: 1 - hold },
					{ maskImage: end, offset: 1 },
				],
				timing
			)
			animation = line.animate(
				[
					{ transform: 'translateX(0)', offset: 0 },
					{ transform: 'translateX(0)', offset: hold },
					{ transform: 'translateX(-' + distance + 'px)', offset: 1 - hold },
					{ transform: 'translateX(-' + distance + 'px)', offset: 1 },
				],
				timing
			)
		}
		const observer = new ResizeObserver(measure)
		observer.observe(frame)
		observer.observe(line)
		reduced.addEventListener('change', measure)
		return () => {
			observer.disconnect()
			animation?.cancel()
			edges?.cancel()
			reduced.removeEventListener('change', measure)
		}
	}, [text])
	return (
		<span className="block overflow-hidden whitespace-nowrap">
			<span ref={label} className="inline-block" dir="auto">
				{text}
			</span>
		</span>
	)
}
