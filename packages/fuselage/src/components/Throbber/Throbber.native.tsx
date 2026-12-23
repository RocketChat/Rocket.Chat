import { useEffect, useRef } from 'react';
import { Animated } from 'react-native';

import { styled, View } from '../../primitives';
import type { CommonAttributes } from '../../types/Attributes.contract';
import type { ThrobberContract } from './Throbber.contract';

export type ThrobberProps = CommonAttributes & ThrobberContract;

const ThrobberFrame = styled(View, {
	flexDirection: 'row',
	justifyContent: 'center',
	gap: 2,
});

const ThrobberDot = styled(View, {
	borderRadius: 'full',
	variants: {
		tone: {
			primary: { backgroundColor: 'rcx-button-background-primary-default' },
			muted: { backgroundColor: 'rcx-button-background-secondary-default' },
		},
	},
});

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
	const count = circleCount || 3;
	const diameter = sizeMap[size] ?? 16;

	return (
		<ThrobberFrame testID={testID}>
			{Array.from({ length: count }, (_, i) => (
				<PulsingDot
					key={i}
					diameter={diameter}
					tone={disabled ? 'muted' : 'primary'}
					delay={i * 160}
					maxDelay={(count - 1) * 160}
					duration={count * 466}
				/>
			))}
		</ThrobberFrame>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- internal helper
function PulsingDot({
	diameter,
	tone,
	delay,
	duration,
	maxDelay,
}: {
	diameter: number;
	tone: 'primary' | 'muted';
	delay: number;
	duration: number;
	maxDelay: number;
}) {
	// oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
	const opacity = useRef(new Animated.Value(1)).current;

	useEffect(() => {
		// oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
		const animation = Animated.loop(
			// oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
			Animated.sequence([
				// oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
				Animated.delay(delay),
				// oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
				Animated.timing(opacity, {
					toValue: 0.2,
					duration: duration / 2,
					useNativeDriver: true,
				}),
				// oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
				Animated.timing(opacity, {
					toValue: 1,
					duration: duration / 2,
					useNativeDriver: true,
				}),
				// oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
				Animated.delay(maxDelay - delay),
			]),
		);
		// oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
		animation.start();
		// oxlint-disable-next-line typescript/no-unsafe-call, typescript/no-unsafe-return -- Animated API types unresolved in lint environment
		return () => animation.stop();
	}, [opacity, delay, duration, maxDelay]);

	return <ThrobberDot tone={tone} width={diameter} height={diameter} render={<Animated.View style={{ opacity }} />} />;
}

export default Throbber;
