import light from '../../../../brand/logos/horizontal-light.svg'
import dark from '../../../../brand/logos/horizontal-dark.svg'

export function BrandLogo() {
	return (
		<>
			<img
				src={light}
				className="h-9 w-auto dark:hidden"
				width="131"
				height="36"
				alt="Boxscast"
			/>
			<img
				src={dark}
				className="hidden h-9 w-auto dark:block"
				width="131"
				height="36"
				alt="Boxscast"
			/>
		</>
	)
}
