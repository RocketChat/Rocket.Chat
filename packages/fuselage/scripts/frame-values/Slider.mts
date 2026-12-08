import { join } from 'node:path';

import { literal } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { percent, themed } from './lib/tokens.mts';
import { webDefaults } from './lib/webDefaults.mts';

const constant = (name: string, value: Parameters<typeof literal>[0]) => `const ${name} = ${literal(value)} as const;`;

const generateSlider = () =>
	[
		constant('sliderFrame', webDefaults({ render: 'div', display: 'flex' })),
		constant('sliderOrientations', {
			horizontal: { flexDirection: 'column', width: percent(100) },
			vertical: { flexDirection: 'row-reverse', height: percent(100) },
		}),
	].join('\n\n');

const generateSliderHead = () =>
	[
		constant('sliderHeadFrame', webDefaults({ render: 'div', display: 'flex', justifyContent: 'space-between' })),
		constant('sliderHeadOrientations', { horizontal: {}, vertical: { flexDirection: 'column' } }),
	].join('\n\n');

const generateSliderTrack = () =>
	[
		constant('sliderTrackFrame', webDefaults({ render: 'div' })),
		constant('sliderTrackOrientations', {
			horizontal: { width: percent(100), height: 30 },
			vertical: { width: 30, height: percent(100) },
		}),
		constant('sliderTrackDisabled', { true: { cursor: 'not-allowed', opacity: 0.4 }, false: {} }),
	].join('\n\n');

const generateSliderThumb = () =>
	[
		constant(
			'sliderThumbFrame',
			webDefaults({
				render: 'div',
				width: 12,
				height: 12,
				borderRadius: percent(50),
				cursor: 'pointer',
				backgroundColor: themed('stroke-highlight'),
			}),
		),
		constant('sliderThumbOrientations', { horizontal: { top: percent(50) }, vertical: { left: percent(50) } }),
		// Disabled wins over active for the cursor, and active only recolors the thumb, as the stylesheet's later rule did
		constant('sliderThumbStates', {
			'rest': {},
			'active': { backgroundColor: themed('font-info') },
			'disabled': { cursor: 'not-allowed' },
			'disabled-active': { cursor: 'not-allowed', backgroundColor: themed('font-info') },
		}),
	].join('\n\n');

const directory = join(import.meta.dirname, '../../src/components/Slider');

const targets: Target[] = [
	{ file: join(directory, 'Slider.tsx'), generate: generateSlider },
	{ file: join(directory, 'SliderHead.tsx'), generate: generateSliderHead },
	{ file: join(directory, 'SliderTrack.tsx'), generate: generateSliderTrack },
	{ file: join(directory, 'SliderThumb.tsx'), generate: generateSliderThumb },
];

export default targets;
