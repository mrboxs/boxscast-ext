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
	themes,
	type Appearance,
} from '../../shared/appearance'
import { Button } from './ui/button'
import { Card, CardHeader, CardTitle, CardContent, CardAction } from './ui/card'
import {
	Field,
	FieldGroup,
	FieldLabel,
	FieldTitle,
	FieldError,
} from './ui/field'
import { InputGroup, InputGroupAddon, InputGroupInput } from './ui/input-group'
import { Switch } from './ui/switch'
import { NativeSelect, NativeSelectOption } from './ui/native-select'
import { ToggleGroup, ToggleGroupItem } from './ui/toggle-group'
import { Separator } from './ui/separator'

const colors = ['#b8f57a', '#ffbc73', '#ff8ca6', '#ae9fff', '#78dfff']
const hex = /^#?[\da-f]{6}$/i

export function AppearanceControls({
	appearance,
	edit,
}: {
	appearance: Appearance
	edit: (patch: Partial<Appearance>) => void
}) {
	const [input, setInput] = useState<string>()
	const invalid = input !== undefined && !hex.test(input)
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
							aria-label="Theme"
							size="sm"
							spacing={2}
							className="theme-picker grid grid-cols-3 @[380px]/field-group:grid-cols-5"
							deselectable={false}
							value={[appearance.theme]}
							onValueChange={([value]) => {
								const theme = themes.find((t) => t === value)
								if (theme) edit({ theme })
							}}
						>
							{themes.map((theme) => (
								<ToggleGroupItem
									key={theme}
									value={theme}
									className="h-auto min-w-0 flex-col gap-2 p-1 pb-2"
								>
									<span
										aria-hidden="true"
										className="theme-sample"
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
								accent(value === 'auto' ? null : value)
							}
						>
							<ToggleGroupItem value="auto" variant="outline" className="h-9">
								<IconSparkles data-icon="inline-start" />
								Auto
							</ToggleGroupItem>
							{colors.map((color) => (
								<ToggleGroupItem
									key={color}
									value={color}
									aria-label={color}
									className="size-8 rounded-full p-0 @xs/field-group:size-9"
								>
									<span
										style={{ backgroundColor: color }}
										className="grid size-7 place-items-center rounded-full text-neutral-950 ring-1 ring-foreground/10"
									>
										{appearance.accent?.toLowerCase() === color && (
											<IconCheck />
										)}
									</span>
								</ToggleGroupItem>
							))}
						</ToggleGroup>
					</Field>
					<Field data-invalid={invalid}>
						<div className="flex flex-wrap items-center gap-2">
							<FieldLabel htmlFor="accent" className="mr-auto">
								Custom color
							</FieldLabel>
							<InputGroup className="w-36">
								<InputGroupAddon>
									<label className="relative grid size-6 cursor-pointer place-items-center rounded-md focus-within:ring-2">
										{appearance.accent ? (
											<span
												className="size-5 rounded-md ring-1 ring-foreground/20"
												style={{ backgroundColor: appearance.accent }}
											/>
										) : (
											<IconColorPicker className="size-4" />
										)}
										<input
											type="color"
											aria-label="Pick custom color"
											className="absolute inset-0 size-full cursor-pointer opacity-0"
											value={appearance.accent ?? colors[0]}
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
									value={input ?? appearance.accent ?? ''}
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
