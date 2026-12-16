import { useState } from 'react'
import { IconCheck, IconColorPicker, IconRestore } from '@tabler/icons-react'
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
import { Input } from './ui/input'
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
		<Card className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
			<CardHeader>
				<CardTitle>Appearance</CardTitle>
				<CardAction>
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
			<CardContent>
				<FieldGroup>
					<Field>
						<FieldTitle>Theme</FieldTitle>
						<ToggleGroup
							aria-label="Theme"
							size="sm"
							spacing={1}
							className="flex-wrap"
							deselectable={false}
							value={[appearance.theme]}
							variant="outline"
							onValueChange={([value]) => {
								const theme = themes.find((t) => t === value)
								if (theme) edit({ theme })
							}}
						>
							{themes.map((theme) => (
								<ToggleGroupItem key={theme} value={theme}>
									{theme === appearance.theme && (
										<IconCheck data-icon="inline-start" />
									)}
									{theme}
								</ToggleGroupItem>
							))}
						</ToggleGroup>
					</Field>
					<Field>
						<FieldTitle>Accent color</FieldTitle>
						<ToggleGroup
							aria-label="Accent color"
							className="flex-wrap"
							spacing={1}
							deselectable={false}
							value={[appearance.accent?.toLowerCase() ?? 'auto']}
							onValueChange={([value]) =>
								accent(value === 'auto' ? null : value)
							}
						>
							<ToggleGroupItem value="auto" variant="outline">
								Auto
							</ToggleGroupItem>
							{colors.map((color) => (
								<ToggleGroupItem
									key={color}
									value={color}
									aria-label={color}
									className="size-9 p-0"
								>
									<span
										style={{ backgroundColor: color }}
										className="grid size-6 place-items-center rounded-full text-neutral-950 ring-1 ring-foreground/10"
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
							<label className="relative grid size-8 cursor-pointer place-items-center rounded-lg border focus-within:ring-2">
								<IconColorPicker className="size-4" />
								<input
									type="color"
									aria-label="Pick custom color"
									className="absolute inset-0 size-full cursor-pointer opacity-0"
									value={appearance.accent ?? colors[0]}
									onInput={(e) => accent(e.currentTarget.value)}
								/>
							</label>
							<Input
								id="accent"
								aria-invalid={invalid}
								aria-describedby={invalid ? 'hex-error' : undefined}
								className="w-26"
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
						</div>
						{invalid && (
							<FieldError id="hex-error">
								Enter six hex digits, for example #78DFFF.
							</FieldError>
						)}
					</Field>
					<Separator />
					<Field orientation="horizontal">
						<FieldLabel htmlFor="artwork">Album cover</FieldLabel>
						<Switch
							id="artwork"
							checked={appearance.artwork}
							onCheckedChange={(artwork) => edit({ artwork })}
						/>
					</Field>
					<Field orientation="horizontal">
						<FieldLabel htmlFor="progress">Progress bar</FieldLabel>
						<Switch
							id="progress"
							checked={appearance.progress}
							onCheckedChange={(progress) => edit({ progress })}
						/>
					</Field>
					<Field orientation="horizontal">
						<FieldLabel htmlFor="delay">Hide when paused</FieldLabel>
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
