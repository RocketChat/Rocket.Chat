import { View } from 'react-native';

import type { CommonAttributes } from '../../types/Attributes.contract.js';
import type { StatusBulletContract } from './StatusBullet.contract.js';

export type StatusBulletProps = CommonAttributes & StatusBulletContract;

const statusColors = {
	online: '#2de0a5',
	away: '#ac892f',
	busy: '#f5455c',
	disabled: '#cbced1',
	offline: undefined,
	loading: undefined,
} as const;

function StatusBullet({ status = 'loading', size, testID }: StatusBulletProps) {
	const diameter = size === 'small' ? 10 : 12;
	const fill = statusColors[status];
	const isRing = status === 'offline' || status === 'loading';

	return (
		<View
			testID={testID}
			accessibilityRole='image'
			aria-hidden
			style={{
				width: diameter,
				height: diameter,
				borderRadius: diameter / 2,
				...(isRing
					? { borderWidth: 2, borderColor: fill ?? '#cbced1', ...(status === 'loading' && { opacity: 0.5 }) }
					: { backgroundColor: fill }),
			}}
		/>
	);
}

export default StatusBullet;
