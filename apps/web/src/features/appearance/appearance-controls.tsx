import { useState } from 'react'
import {
	IconCheck,
	IconColorPicker,
	IconRestore,
	IconAdjustmentsHorizontal,
	IconPhoto,
	IconVinyl,
	IconTimeline,
	IconClockPause,
	IconSparkles,
} from '@tabler/icons-react'
import {
	defaults,
	delays,
	classic,
	stickers,
	pixels,
	illustrated,
	type Appearance,
} from '@boxscast/shared/appearance'
import { Button } from '@/components/ui/button'
import {
	Card,
	CardHeader,
	CardTitle,
	CardContent,
	CardAction,
} from '@/components/ui/card'
import {
	Field,
	FieldGroup,
	FieldLabel,
	FieldTitle,
	FieldError,
} from '@/components/ui/field'
import {
	InputGroup,
	InputGroupAddon,
	InputGroupInput,
} from '@/components/ui/input-group'
import { Switch } from '@/components/ui/switch'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Separator } from '@/components/ui/separator'
import { lightSwatch } from '@/components/overlay/accents'

const families = [
	{ name: 'Classic', themes: classic },
	{ name: 'Sticker', themes: stickers },
	{ name: 'Pixel', themes: pixels },
]
const colors = ['#b8f57a', '#ffbc73', '#ff8ca6', '#ae9fff', '#78dfff']
const hex = /^#?[\da-f]{6}$/i

function Swatches({
	palette,
	selected,
	fromCover = false,
}: {
	palette: Array<string>
	selected: string | null
	fromCover?: boolean
}) {
	return palette.map((color) => (
		<ToggleGroupItem
			key={color}
			value={color}
			aria-label={fromCover ? 'Pick ' + color : color}
			className="size-8 rounded-full p-0 @xs/field-group:size-9"
		>
			<span
				className="grid size-7 place-items-center rounded-full ring-1 ring-foreground/10"
				style={{
					backgroundColor: color,
					color: lightSwatch(color) ? 'black' : 'white',
				}}
			>
				{selected?.toLowerCase() === color && <IconCheck />}
			</span>
		</ToggleGroupItem>
	))
}

export function AppearanceControls({
	colors: album = [],
	appearance,
	edit,
}: {
	colors?: Array<string>
	appearance: Appearance
	edit: (patch: Partial<Appearance>) => void
}) {
	const [input, setInput] = useState<string>()
	const invalid = input !== undefined && !hex.test(input)
	const family =
		families.find((group) =>
			group.themes.some((name) => name === appearance.theme)
		) ?? families[0]
	const special = illustrated(appearance.theme)
	const selected = appearance.accent === 'original' ? null : appearance.accent
	function choose(theme: Appearance['theme']) {
		setInput(undefined)
		edit({ theme, accent: illustrated(theme) ? appearance.accent : selected })
	}
	function accent(value: string | null) {
		setInput(undefined)
		edit({ accent: value })
	}
	return (
		<Card className="min-w-0 sm:[--card-spacing:--spacing(5)]">
			<CardHeader className="items-center">
				<CardTitle className="flex items-center gap-2">
					<IconAdjustmentsHorizontal className="size-5 text-muted-foreground" />
					Appearance
				</CardTitle>
				<CardAction className="row-span-1">
					<Button
						size="sm"
						variant="ghost"
						onClick={() => {
							setInput(undefined)
							edit(defaults)
						}}
					>
						<IconRestore data-icon="inline-start" />
						Restore defaults
					</Button>
				</CardAction>
			</CardHeader>
			<CardContent className="flex flex-1">
				<FieldGroup className="justify-between">
					<Field>
						<FieldTitle>Theme</FieldTitle>
						<ToggleGroup
							aria-label="Theme family"
							size="sm"
							variant="outline"
							deselectable={false}
							className="w-full"
							value={[family.name]}
							onValueChange={([name]) => {
								const group = families.find((item) => item.name === name)
								if (group && group !== family) choose(group.themes[0])
							}}
						>
							{families.map(({ name }) => (
								<ToggleGroupItem key={name} value={name} className="flex-1">
									{name}
								</ToggleGroupItem>
							))}
						</ToggleGroup>
						<ToggleGroup
							aria-label="Theme"
							size="sm"
							spacing={2}
							className={
								special
									? 'theme-picker grid w-full grid-cols-2 @[340px]/field-group:grid-cols-4'
									: 'theme-picker grid w-full grid-cols-3 @[380px]/field-group:grid-cols-5'
							}
							deselectable={false}
							value={[appearance.theme]}
							onValueChange={([value]) => {
								const theme = family.themes.find((t) => t === value)
								if (theme) choose(theme)
							}}
						>
							{family.themes.map((theme) => (
								<ToggleGroupItem
									key={theme}
									value={theme}
									className="h-auto min-w-0 flex-col gap-2 p-1 pb-2"
								>
									<span
										aria-hidden="true"
										className="theme-sample"
										data-family={family.name}
										data-theme={theme}
									>
										<span>
											<span />
										</span>
									</span>
									{theme}
								</ToggleGroupItem>
							))}
						</ToggleGroup>
					</Field>
					<Separator />
					<Field>
						<FieldTitle>Accent color</FieldTitle>
						<ToggleGroup
							aria-label="Accent color"
							className="flex-wrap justify-between gap-1"
							spacing={1}
							deselectable={false}
							value={[appearance.accent?.toLowerCase() ?? 'auto']}
							onValueChange={([value]) =>
								value && accent(value === 'auto' ? null : value)
							}
						>
							{special && (
								<ToggleGroupItem
									value="original"
									variant="outline"
									className="h-9"
								>
									Original
								</ToggleGroupItem>
							)}
							<ToggleGroupItem value="auto" variant="outline" className="h-9">
								<IconSparkles data-icon="inline-start" />
								Auto
							</ToggleGroupItem>
							<Swatches palette={colors} selected={selected} />
						</ToggleGroup>
						{special && album.length > 0 && (
							<div className="flex flex-wrap items-center justify-between gap-2">
								<FieldTitle>Pick from cover</FieldTitle>
								<ToggleGroup
									aria-label="Pick from cover"
									spacing={1}
									deselectable={false}
									value={[selected?.toLowerCase() ?? '']}
									onValueChange={([value]) => {
										if (value) accent(value)
									}}
								>
									<Swatches palette={album} selected={selected} fromCover />
								</ToggleGroup>
							</div>
						)}
					</Field>
					<Field data-invalid={invalid}>
						<div className="flex flex-wrap items-center gap-2">
							<FieldLabel htmlFor="accent" className="mr-auto">
								Custom color
							</FieldLabel>
							<InputGroup className="w-36">
								<InputGroupAddon>
									<label className="relative grid size-6 cursor-pointer place-items-center rounded-md focus-within:ring-2">
										{selected ? (
											<span
												className="size-5 rounded-md ring-1 ring-foreground/20"
												style={{ backgroundColor: selected }}
											/>
										) : (
											<IconColorPicker className="size-4" />
										)}
										<input
											type="color"
											aria-label="Pick custom color"
											className="absolute inset-0 size-full cursor-pointer opacity-0"
											value={selected ?? colors[0]}
											onInput={(e) => accent(e.currentTarget.value)}
										/>
									</label>
								</InputGroupAddon>
								<InputGroupInput
									id="accent"
									aria-invalid={invalid}
									aria-describedby={invalid ? 'hex-error' : undefined}
									className="font-mono"
									placeholder="#RRGGBB"
									maxLength={7}
									autoComplete="off"
									value={input ?? selected ?? ''}
									onValueChange={(value) => {
										setInput(value)
										if (hex.test(value)) {
											edit({ accent: '#' + value.replace('#', '') })
										}
									}}
									onBlur={() => {
										if (!invalid) setInput(undefined)
									}}
								/>
							</InputGroup>
						</div>
						{invalid && (
							<FieldError id="hex-error">
								Enter six hex digits, for example #78DFFF.
							</FieldError>
						)}
					</Field>
					<Separator />
					<Field orientation="horizontal">
						<FieldLabel htmlFor="artwork">
							<IconPhoto className="size-4 text-muted-foreground" />
							Album cover
						</FieldLabel>
						<Switch
							id="artwork"
							checked={appearance.artwork}
							onCheckedChange={(artwork) => edit({ artwork })}
						/>
					</Field>
					<Field orientation="horizontal">
						<FieldLabel htmlFor="vinyl">
							<IconVinyl className="size-4 text-muted-foreground" />
							Vinyl
						</FieldLabel>
						<Switch
							id="vinyl"
							checked={appearance.vinyl ?? false}
							onCheckedChange={(vinyl) => edit({ vinyl })}
						/>
					</Field>
					<Field orientation="horizontal">
						<FieldLabel htmlFor="progress">
							<IconTimeline className="size-4 text-muted-foreground" />
							Progress bar
						</FieldLabel>
						<Switch
							id="progress"
							checked={appearance.progress}
							onCheckedChange={(progress) => edit({ progress })}
						/>
					</Field>
					<Field orientation="horizontal">
						<FieldLabel htmlFor="delay">
							<IconClockPause className="size-4 text-muted-foreground" />
							Hide when paused
						</FieldLabel>
						<NativeSelect
							id="delay"
							value={appearance.hideAfter}
							onChange={(event) => {
								const hideAfter = delays.find(
									(n) => n === Number(event.target.value)
								)
								if (hideAfter !== undefined) edit({ hideAfter })
							}}
						>
							{delays.map((delay) => (
								<NativeSelectOption key={delay} value={delay}>
									{delay ? 'After ' + delay + ' seconds' : 'Never'}
								</NativeSelectOption>
							))}
						</NativeSelect>
					</Field>
				</FieldGroup>
			</CardContent>
		</Card>
	)
}
