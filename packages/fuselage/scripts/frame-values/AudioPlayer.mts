import { join } from 'node:path';

import { literal } from './lib/literal.mts';
import type { Value } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { textFrameDefaults } from './lib/textFrameDefaults.mts';
import { fontScale, percent, radius, rem, size, space, themed } from './lib/tokens.mts';
import { webDefaults } from './lib/webDefaults.mts';

const constant = (name: string, value: Value) => `const ${name} = ${literal(value)} as const;`;

const textFrame = (style: Record<string, Value>) => {
	const frame = webDefaults(style);
	return { ...textFrameDefaults(frame), ...frame };
};

const fill = { top: 0, right: 0, bottom: 0, left: 0 };

const parts: Record<string, Record<string, Value>> = {
	AudioPlayerBox: {
		audioPlayerBox: webDefaults({
			render: 'div',
			display: 'flex',
			alignItems: 'center',
			width: percent(100),
			maxWidth: rem(368),
			padding: space('x8'),
			borderWidth: 1,
			borderStyle: 'solid',
			borderColor: themed('stroke-extra-light'),
			borderRadius: radius('medium'),
			backgroundColor: themed('surface-tint'),
		}),
	},
	AudioPlayerControlsRow: {
		audioPlayerControls: webDefaults({ render: 'div', display: 'flex', alignItems: 'center', width: percent(100), gap: space('x12') }),
	},
	AudioPlayerError: {
		audioPlayerError: textFrame({ render: 'div', flexGrow: 1, color: themed('font-default'), ...fontScale('c1') }),
	},
	AudioPlayerRange: {
		audioPlayerRange: webDefaults({ render: 'div', flexGrow: 1, minWidth: 0 }),
	},
	AudioPlayerTime: {
		audioPlayerTime: textFrame({ render: 'div', flexShrink: 0, color: themed('font-secondary-info'), ...fontScale('c1') }),
		audioPlayerTimeLoading: { true: { color: themed('font-annotation') }, false: {} },
	},
	AudioPlayerSpeed: {
		audioPlayerSpeed: webDefaults({ render: 'div', display: 'flex', justifyContent: 'center', flexShrink: 0, width: size('x64') }),
	},
	WaveformTrack: {
		waveformTrack: webDefaults({
			render: 'div',
			position: 'relative',
			display: 'flex',
			flexGrow: 1,
			alignItems: 'center',
			justifyContent: 'center',
			minWidth: 0,
			height: size('x28'),
			overflow: 'hidden',
		}),
	},
	WaveformBar: {
		waveformBar: webDefaults({ render: 'span', flexShrink: 0, width: 3, borderRadius: radius('full') }),
		waveformBarPlayed: {
			true: { backgroundColor: themed('badge-background-level-2') },
			false: { backgroundColor: themed('badge-background-level-1') },
		},
	},
	WaveformFocusRing: {
		waveformFocusRing: webDefaults({
			render: 'div',
			position: 'absolute',
			...fill,
			borderWidth: 2,
			borderStyle: 'solid',
			borderColor: themed('stroke-highlight'),
			borderRadius: radius('medium'),
		}),
	},
	WaveformInput: {
		waveformInput: webDefaults({
			render: 'input',
			position: 'absolute',
			...fill,
			width: percent(100),
			height: percent(100),
			margin: 0,
			opacity: 0,
		}),
	},
};

const directory = join(import.meta.dirname, '../../src/components/AudioPlayer');

const targets: Target[] = Object.entries(parts).map(([part, constants]) => ({
	file: join(directory, `${part}.tsx`),
	generate: () =>
		Object.entries(constants)
			.map(([name, value]) => constant(name, value))
			.join('\n\n'),
}));

export default targets;
