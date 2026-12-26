import { useLayoutEffect, useRef, useState } from 'react';
import { PanResponder } from 'react-native';

import { styled, View } from '../../primitives';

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

const SliderFrame = styled(View, {
	height: 32,
	justifyContent: 'center',
});

const SliderTrack = styled(View, {
	height: 4,
	borderRadius: 2,
	backgroundColor: 'rcx-stroke-light',
});

const SliderFill = styled(View, {
	height: 4,
	borderRadius: 2,
	variants: {
		look: {
			enabled: { backgroundColor: 'rcx-button-background-primary-default' },
			disabled: { backgroundColor: 'rcx-button-background-primary-disabled' },
		},
	},
});

const SliderThumb = styled(View, {
	position: 'absolute',
	width: THUMB,
	height: THUMB,
	borderRadius: THUMB / 2,
	borderWidth: 2,
	backgroundColor: 'rcx-surface-light',
	variants: {
		look: {
			enabled: { borderColor: 'rcx-button-background-primary-default' },
			disabled: { borderColor: 'rcx-button-background-primary-disabled' },
		},
	},
});

// ponytail: single thumb only, no multiThumb; add a second thumb when a range slider is needed
function Slider({ value, defaultValue = 0, onChange, minValue = 0, maxValue = 100, step = 1, disabled = false }: SliderProps) {
	const [inner, setInner] = useState(defaultValue);
	const [width, setWidth] = useState(0);
	const current = Math.min(maxValue, Math.max(minValue, value ?? inner));
	const ratio = maxValue === minValue ? 0 : (current - minValue) / (maxValue - minValue);
	// A touch on the thumb keeps its value: touches map onto the interval the thumb's center travels
	const travel = Math.max(0, width - THUMB);
	const look = disabled ? 'disabled' : 'enabled';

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
		<SliderFrame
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
			// oxlint-disable-next-line rocket.chat/render-element-spread -- touch handlers only, no `className` to lose
			{...responder.panHandlers}
		>
			{/* Children ignore touches so locationX stays relative to the track */}
			<SliderTrack pointerEvents='none'>
				<SliderFill look={look} width={THUMB / 2 + ratio * travel} />
			</SliderTrack>
			<SliderThumb pointerEvents='none' look={look} left={ratio * travel} />
		</SliderFrame>
	);
}

export default Slider;
