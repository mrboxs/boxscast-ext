import type { ComponentProps } from 'react'
import { illustrated } from '@boxscast/shared/appearance'
import { Classic } from '../themes/classic/classic'
import { Illustrated } from './illustrated'

export function NowPlaying(props: ComponentProps<typeof Classic>) {
	const { theme } = props.appearance
	return illustrated(theme) ? (
		<Illustrated
			theme={theme}
			track={props.track}
			appearance={props.appearance}
			cover={props.cover}
		/>
	) : (
		<Classic {...props} />
	)
}
