import { styled, View } from '../../primitives';
import type { CommonAttributes } from '../../types/Attributes.contract';
import type { StatusBulletContract } from './StatusBullet.contract';

export type StatusBulletProps = CommonAttributes & StatusBulletContract;

const StatusBulletFrame = styled(View, {
	borderRadius: 'full',
	variants: {
		sizing: {
			regular: { width: 12, height: 12 },
			small: { width: 10, height: 10 },
		},
		status: {
			online: { backgroundColor: 'rcx-status-bullet-online' },
			away: { backgroundColor: 'rcx-status-bullet-away' },
			busy: { backgroundColor: 'rcx-status-bullet-busy' },
			disabled: { backgroundColor: 'rcx-status-bullet-disabled' },
			offline: { borderWidth: 2, borderColor: 'rcx-status-bullet-offline' },
			loading: { borderWidth: 2, borderColor: 'rcx-status-bullet-loading', opacity: 0.5 },
		},
	},
});

function StatusBullet({ status = 'loading', size, testID }: StatusBulletProps) {
	return <StatusBulletFrame testID={testID} role='img' aria-hidden sizing={size === 'small' ? 'small' : 'regular'} status={status} />;
}

export default StatusBullet;
