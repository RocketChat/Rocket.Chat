import { join } from 'node:path';

import { constant, textPart, viewPart } from './lib/messageFrames.mts';
import type { Target } from './lib/target.mts';
import { fontScale, space, themed } from './lib/tokens.mts';

const component = (file: string) => join(import.meta.dirname, '../../src/components/Message/MessageDeliveryStatus', file);

const generate = () =>
	[
		constant('messageDeliveryStatusFrame', viewPart({ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space('x8') })),
		constant(
			'messageDeliveryStatusLabelFrame',
			textPart({ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: space('x4'), ...fontScale('c1') }),
		),
		constant('messageDeliveryStatusTones', {
			sending: { color: themed('font-hint') },
			queued: { color: themed('font-hint') },
			retrying: { color: themed('font-secondary-info') },
			failed: { color: themed('font-danger') },
		}),
	].join('\n');

export default [{ file: component('MessageDeliveryStatus.tsx'), generate }] satisfies Target[];
