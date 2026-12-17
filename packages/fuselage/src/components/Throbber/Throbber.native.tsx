import buttonTokens from '@rocket.chat/fuselage-tokens/dist/button.json';
import { useEffect, useRef } from 'react';
import { Animated, View, useColorScheme } from 'react-native';

import type { CommonAttributes } from '../../types/Attributes.contract';
import type { ThrobberContract } from './Throbber.contract';

export type ThrobberProps = CommonAttributes & ThrobberContract;

const sizeMap: Record<string, number> = {
	x4: 4,
	x8: 8,
	x12: 12,
	x16: 16,
	x20: 20,
	x24: 24,
	x32: 32,
	x40: 40,
};

function Throbber({ disabled, size = 'x16', circleCount = 3, testID }: ThrobberProps) {
	const scheme = useColorScheme();
	const themeKey = scheme === 'dark' ? 'dark' : 'light';
	const button = buttonTokens[themeKey];
	const count = circleCount || 3;
	const diameter = sizeMap[size] ?? 16;
	const activeColor = disabled ? button.backgroundSecondaryDefault : button.backgroundPrimaryDefault;
	const color = activeColor;

	return (
		<View testID={testID} style={{ flexDirection: 'row', justifyContent: 'center', gap: 2 }}>
			{Array.from({ length: count }, (_, i) => (
				<PulsingDot key={i} diameter={diameter} color={color} delay={i * 160} maxDelay={(count - 1) * 160} duration={count * 466} />
			))}
		</View>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- internal helper
function PulsingDot({
	diameter,
	color,
	delay,
	duration,
	maxDelay,
}: {
	diameter: number;
	color?: string;
	delay: number;
	duration: number;
	maxDelay: number;
}) {
	const opacity = useRef(new Animated.Value(1)).current;

	useEffect(() => {
		const animation = Animated.loop(
			Animated.sequence([
				Animated.delay(delay),
				Animated.timing(opacity, {
					toValue: 0.2,
					duration: duration / 2,
					useNativeDriver: true,
				}),
				Animated.timing(opacity, {
					toValue: 1,
					duration: duration / 2,
					useNativeDriver: true,
				}),
				Animated.delay(maxDelay - delay),
			]),
		);
		animation.start();
		return () => animation.stop();
	}, [opacity, delay, duration, maxDelay]);

	return (
		<Animated.View
			style={{
				width: diameter,
				height: diameter,
				borderRadius: diameter / 2,
				opacity,
				...(color ? { backgroundColor: color } : {}),
			}}
		/>
	);
}

export default Throbber;
