import { join } from 'node:path';

import { constant, focusRing, textPart, viewPart } from './lib/messageFrames.mts';
import type { Target } from './lib/target.mts';
import { fontScale, offScale, space, themed } from './lib/tokens.mts';

const component = (file: string) => join(import.meta.dirname, '../../src/components/Message/MessageDeliveryStatus', file);

const generateStatus = () =>
	[
		constant('messageDeliveryStatusFrame', viewPart({ flexDirection: 'column', alignItems: 'flex-start', gap: offScale(2) })),
		constant(
			'messageDeliveryStatusLabelFrame',
			textPart({ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: space('x4'), ...fontScale('c1') }),
		),
		constant('messageDeliveryStatusTones', {
			sending: { color: themed('font-hint') },
			queued: { color: themed('font-hint') },
			retrying: { color: themed('status-font-on-warning') },
			failed: { color: themed('font-danger') },
		}),
		constant('messageDeliveryStatusActionsFrame', viewPart({ flexDirection: 'row', gap: space('x12') })),
	].join('\n');

const generateAction = () =>
	[
		constant(
			'messageDeliveryStatusActionFrame',
			textPart({
				margin: 0,
				padding: 0,
				borderWidth: 0,
				backgroundColor: 'transparent',
				cursor: 'pointer',
				textDecorationLine: { hover: 'underline' },
				...fontScale('c2'),
				...focusRing,
			}),
		),
		constant('messageDeliveryStatusActionTones', {
			default: { color: themed('font-info') },
			danger: { color: themed('font-danger') },
		}),
	].join('\n');

export default [
	{ file: component('MessageDeliveryStatus.tsx'), generate: generateStatus },
	{ file: component('MessageDeliveryStatusAction.tsx'), generate: generateAction },
] satisfies Target[];
