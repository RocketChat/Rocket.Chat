import buttonTokens from '@rocket.chat/fuselage-tokens/dist/button.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import surfaceTokens from '@rocket.chat/fuselage-tokens/dist/surface.json';
import { useLayoutEffect, useRef, useState } from 'react';
import { PanResponder, View, useColorScheme } from 'react-native';

export type SliderProps = {
	value?: number;
	defaultValue?: number;
	onChange?: (value: number) => void;
	minValue?: number;
	maxValue?: number;
	step?: number;
	disabled?: boolean;
};

const THUMB = 20;
const TOUCH_SLOP = 8;

// ponytail: single thumb only, no multiThumb; add a second thumb when a range slider is needed
function Slider({ value, defaultValue = 0, onChange, minValue = 0, maxValue = 100, step = 1, disabled = false }: SliderProps) {
	// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unresolved in the lint environment
	const scheme = useColorScheme();
	const themeKey = scheme === 'dark' ? 'dark' : 'light';
	const btn = buttonTokens[themeKey];
	const stroke = strokeTokens[themeKey];
	const surface = surfaceTokens[themeKey];
	const [inner, setInner] = useState(defaultValue);
	const [width, setWidth] = useState(0);
	const current = Math.min(maxValue, Math.max(minValue, value ?? inner));
	const ratio = maxValue === minValue ? 0 : (current - minValue) / (maxValue - minValue);
	// A touch on the thumb keeps its value: touches map onto the interval the thumb's center travels
	const travel = Math.max(0, width - THUMB);
	const fill = disabled ? btn.backgroundPrimaryDisabled : btn.backgroundPrimaryDefault;

	const validStep = step > 0 && Number.isFinite(step);

	const change = (to: number) => {
		if (disabled) {
			return;
		}
		const next = Math.min(maxValue, Math.max(minValue, to));
		if (value === undefined) {
			setInner(next);
		}
		onChange?.(next);
	};

	const commit = (x: number) => {
		if (!travel) {
			return;
		}
		const raw = minValue + ((x - THUMB / 2) / travel) * (maxValue - minValue);
		change(validStep ? minValue + Math.round((raw - minValue) / step) * step : raw);
	};

	// Without a usable step, assistive technology moves the value by a hundredth of the range
	const accessibilityStep = validStep ? step : (maxValue - minValue) / 100;

	// The responder is created once, so it reads the latest props through a ref
	const latest = useRef({ commit, disabled });
	useLayoutEffect(() => {
		latest.current = { commit, disabled };
	});
	const grabbedAt = useRef(0);
	const dragging = useRef(false);

	// A gesture changes the value only once it is a horizontal drag or a tap, so a vertical swipe still scrolls the page
	const responder = useRef(
		// oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
		PanResponder.create({
			onStartShouldSetPanResponder: () => !latest.current.disabled,
			onMoveShouldSetPanResponder: () => !latest.current.disabled,
			onPanResponderTerminationRequest: () => !dragging.current,
			onPanResponderGrant: (event: { nativeEvent: { locationX: number } }) => {
				grabbedAt.current = event.nativeEvent.locationX;
				dragging.current = false;
			},
			onPanResponderMove: (_event: unknown, gesture: { dx: number; dy: number }) => {
				if (!dragging.current && Math.abs(gesture.dx) > TOUCH_SLOP && Math.abs(gesture.dx) > Math.abs(gesture.dy)) {
					dragging.current = true;
				}
				if (dragging.current) {
					latest.current.commit(grabbedAt.current + gesture.dx);
				}
			},
			onPanResponderRelease: (_event: unknown, gesture: { dx: number; dy: number }) => {
				if (!dragging.current && Math.abs(gesture.dx) <= TOUCH_SLOP && Math.abs(gesture.dy) <= TOUCH_SLOP) {
					latest.current.commit(grabbedAt.current);
				}
				dragging.current = false;
			},
			onPanResponderTerminate: () => {
				dragging.current = false;
			},
		}),
	).current;

	return (
		<View
			role='slider'
			aria-valuemin={minValue}
			aria-valuemax={maxValue}
			aria-valuenow={current}
			accessibilityState={{ disabled }}
			accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
			onAccessibilityAction={(event: { nativeEvent: { actionName: string } }) => {
				if (event.nativeEvent.actionName === 'increment') {
					change(current + accessibilityStep);
				} else if (event.nativeEvent.actionName === 'decrement') {
					change(current - accessibilityStep);
				}
			}}
			onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
			style={{ height: 32, justifyContent: 'center' }}
			{...responder.panHandlers}
		>
			{/* Children ignore touches so locationX stays relative to the track */}
			<View pointerEvents='none' style={{ height: 4, borderRadius: 2, backgroundColor: stroke.light }}>
				<View
					style={{
						width: THUMB / 2 + ratio * travel,
						height: 4,
						borderRadius: 2,
						backgroundColor: fill,
					}}
				/>
			</View>
			<View
				pointerEvents='none'
				style={{
					position: 'absolute',
					left: ratio * travel,
					width: THUMB,
					height: THUMB,
					borderRadius: THUMB / 2,
					borderWidth: 2,
					borderColor: fill,
					backgroundColor: surface.light,
				}}
			/>
		</View>
	);
}

export default Slider;
