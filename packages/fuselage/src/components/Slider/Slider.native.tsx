import { useState } from 'react';
import { Pressable, View } from 'react-native';
import buttonTokens from '@rocket.chat/fuselage-tokens/dist/button.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import surfaceTokens from '@rocket.chat/fuselage-tokens/dist/surface.json';

export type SliderProps = {
	value?: number;
	defaultValue?: number;
	onChange?: (value: number) => void;
	minValue?: number;
	maxValue?: number;
	step?: number;
	disabled?: boolean;
};

const btn = buttonTokens.light;
const stroke = strokeTokens.light;
const surface = surfaceTokens.light;

const THUMB = 20;

// ponytail: tap-to-set only, no drag and no multiThumb; add a PanResponder when needed
function Slider({ value, defaultValue = 0, onChange, minValue = 0, maxValue = 100, step = 1, disabled = false }: SliderProps) {
	const [inner, setInner] = useState(defaultValue);
	const [width, setWidth] = useState(0);
	const current = Math.min(maxValue, Math.max(minValue, value ?? inner));
	const ratio = maxValue === minValue ? 0 : (current - minValue) / (maxValue - minValue);
	const fill = disabled ? btn.backgroundPrimaryDisabled : btn.backgroundPrimaryDefault;

	return (
		<Pressable
			role='slider'
			aria-valuemin={minValue}
			aria-valuemax={maxValue}
			aria-valuenow={current}
			accessibilityState={{ disabled }}
			disabled={disabled}
			onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
			onPress={(event) => {
				if (!width) {
					return;
				}
				const raw = minValue + (event.nativeEvent.locationX / width) * (maxValue - minValue);
				const stepped = minValue + Math.round((raw - minValue) / step) * step;
				const next = Math.min(maxValue, Math.max(minValue, stepped));
				if (value === undefined) {
					setInner(next);
				}
				onChange?.(next);
			}}
			style={{ height: 32, justifyContent: 'center' }}
		>
			<View style={{ height: 4, borderRadius: 2, backgroundColor: stroke.light }}>
				<View style={{ width: `${ratio * 100}%`, height: 4, borderRadius: 2, backgroundColor: fill }} />
			</View>
			<View
				style={{
					position: 'absolute',
					left: Math.max(0, ratio * width - THUMB / 2),
					width: THUMB,
					height: THUMB,
					borderRadius: THUMB / 2,
					borderWidth: 2,
					borderColor: fill,
					backgroundColor: surface.light,
				}}
			/>
		</Pressable>
	);
}

export default Slider;
