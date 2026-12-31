import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import { useEffect, useRef } from 'react';
import { Animated, useColorScheme } from 'react-native';

import type { CommonAttributes } from '../../types/Attributes.contract';
import type { SkeletonContract } from './Skeleton.contract';

export type SkeletonProps = CommonAttributes & SkeletonContract;

const parseDimension = (value: number | string | undefined): number | string | undefined => {
	if (value === undefined) return undefined;
	if (typeof value === 'number') return value;
	if (value === 'full') return '100%';
	if (value.startsWith('x')) return parseInt(value.slice(1), 10) || undefined;
	if (value.endsWith('px')) return parseInt(value, 10) || undefined;
	return undefined;
};

function Skeleton({ variant = 'text', width, height, testID }: SkeletonProps) {
	const scheme = useColorScheme();
	const themeKey = scheme === 'dark' ? 'dark' : 'light';
	const stroke = strokeTokens[themeKey];
	const opacity = useRef(new Animated.Value(0.1)).current;

	useEffect(() => {
		const animation = Animated.loop(
			Animated.sequence([
				Animated.timing(opacity, {
					toValue: 0.3,
					duration: 800,
					useNativeDriver: true,
				}),
				Animated.timing(opacity, {
					toValue: 0.1,
					duration: 800,
					useNativeDriver: true,
				}),
			]),
		);
		animation.start();
		return () => animation.stop();
	}, [opacity]);

	const w = parseDimension(width);
	const h = parseDimension(height);
	const isCircle = variant === 'circle';
	const isText = variant === 'text';
	const fallbackHeight = isCircle ? w : undefined;

	return (
		<Animated.View
			testID={testID}
			style={{
				backgroundColor: stroke.extraDark,
				borderRadius: isCircle ? 9999 : 4,
				opacity,
				width: w ?? (isText ? '100%' : undefined),
				height: h ?? (isText ? 16 : fallbackHeight),
				...(isText ? { transform: [{ scaleY: 0.6 }] } : {}),
			}}
		/>
	);
}

export default Skeleton;
