import { useEffect, useRef } from 'react';
import { Animated } from 'react-native';

import { styled, View } from '../../primitives';
import type { CommonAttributes } from '../../types/Attributes.contract';
import type { SkeletonContract } from './Skeleton.contract';

export type SkeletonProps = CommonAttributes & SkeletonContract;

const SkeletonFrame = styled(View, {
	backgroundColor: 'rcx-stroke-extra-dark',
	variants: {
		shape: {
			text: { borderRadius: 'medium', scaleY: 0.6 },
			rect: { borderRadius: 'medium' },
			circle: { borderRadius: 'full' },
		},
	},
});

const parseDimension = (value: number | string | undefined): number | string | undefined => {
	if (value === undefined) return undefined;
	if (typeof value === 'number') return value;
	if (value === 'full') return '100%';
	if (value.startsWith('x')) return parseInt(value.slice(1), 10) || undefined;
	if (value.endsWith('px')) return parseInt(value, 10) || undefined;
	return undefined;
};

function Skeleton({ variant = 'text', width, height, testID }: SkeletonProps) {
	// oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
	const opacity = useRef(new Animated.Value(0.1)).current;

	useEffect(() => {
		// oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
		const animation = Animated.loop(
			// oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
			Animated.sequence([
				// oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
				Animated.timing(opacity, {
					toValue: 0.3,
					duration: 800,
					useNativeDriver: true,
				}),
				// oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
				Animated.timing(opacity, {
					toValue: 0.1,
					duration: 800,
					useNativeDriver: true,
				}),
			]),
		);
		// oxlint-disable-next-line typescript/no-unsafe-call -- Animated API types unresolved in lint environment
		animation.start();
		// oxlint-disable-next-line typescript/no-unsafe-call, typescript/no-unsafe-return -- Animated API types unresolved in lint environment
		return () => animation.stop();
	}, [opacity]);

	const w = parseDimension(width);
	const h = parseDimension(height);
	const isCircle = variant === 'circle';
	const isText = variant === 'text';
	const fallbackHeight = isCircle ? w : undefined;

	return (
		<SkeletonFrame
			testID={testID}
			shape={variant}
			width={w ?? (isText ? '100%' : undefined)}
			height={h ?? (isText ? 16 : fallbackHeight)}
			render={<Animated.View style={{ opacity }} />}
		/>
	);
}

export default Skeleton;
