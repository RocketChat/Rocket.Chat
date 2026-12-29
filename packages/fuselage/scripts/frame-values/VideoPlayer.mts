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

// The ring a transparent range input or the video cannot draw itself
const focusRing = webDefaults({
	render: 'div',
	position: 'absolute',
	...fill,
	borderWidth: 2,
	borderStyle: 'solid',
	borderColor: themed('stroke-highlight'),
	borderRadius: radius('medium'),
	pointerEvents: 'none',
});

const seekInput = webDefaults({
	render: 'input',
	position: 'absolute',
	top: 0,
	bottom: 0,
	// Half the browser's own thumb past each end, so the drawn thumb stays under the pointer all the way
	start: -8,
	width: 'calc(100% + 16px)',
	height: percent(100),
	margin: 0,
	opacity: 0,
	cursor: 'pointer',
});

// The same feedback as the inverted IconButton beside the speed button
const veil = (share: number) => `color-mix(in srgb, ${themed('font-pure-white')} ${share}%, transparent)`;

const darkened = (share: number) => `color-mix(in srgb, ${themed('font-pure-black')} ${share}%, ${themed('surface-overlay')})`;

const parts: Record<string, Record<string, Value>> = {
	VideoPlayer: {
		videoPlayerFrame: webDefaults({
			render: 'div',
			position: 'relative',
			display: 'flex',
			overflow: 'hidden',
			alignItems: 'center',
			justifyContent: 'center',
			width: percent(100),
			// Room for the controls over a video much wider than it is tall
			minHeight: rem(160),
			borderRadius: radius('medium'),
			backgroundColor: themed('surface-overlay'),
			color: themed('font-pure-white'),
		}),
		// In full screen the box is as tall as the screen, so the video may be as tall as the box
		videoPlayerVideo: webDefaults({ render: 'video', display: 'block', width: percent(100), objectFit: 'contain' }),
		videoPlayerVideoFullScreen: { true: { maxHeight: percent(100) }, false: { maxHeight: rem(368) } },
		videoPlayerFocusRing: focusRing,
		videoPlayerError: textFrame({
			render: 'div',
			position: 'absolute',
			...fill,
			display: 'flex',
			flexDirection: 'column',
			alignItems: 'center',
			justifyContent: 'center',
			gap: space('x8'),
			padding: space('x24'),
			textAlign: 'center',
			color: themed('font-default'),
			backgroundColor: themed('surface-tint'),
			...fontScale('p2m'),
		}),
		videoPlayerLoading: webDefaults({
			render: 'div',
			position: 'absolute',
			display: 'flex',
			alignItems: 'center',
			justifyContent: 'center',
			width: size('x48'),
			height: size('x48'),
			borderRadius: radius('full'),
			backgroundColor: themed('surface-overlay'),
		}),
		videoPlayerStart: webDefaults({ render: 'div', position: 'absolute' }),
		videoPlayerDuration: textFrame({
			render: 'span',
			position: 'absolute',
			end: 8,
			bottom: 8,
			paddingInline: space('x4'),
			borderRadius: radius('small'),
			backgroundColor: themed('surface-overlay'),
			...fontScale('c2'),
		}),
		videoPlayerProgressLine: webDefaults({ render: 'div', position: 'absolute', start: 0, end: 0, bottom: 0, height: size('x2') }),
	},
	VideoPlayerControls: {
		videoPlayerControls: webDefaults({
			render: 'div',
			position: 'absolute',
			start: 0,
			end: 0,
			bottom: 0,
			display: 'flex',
			flexDirection: 'column',
			paddingInline: space('x4'),
			paddingBottom: space('x4'),
			backgroundColor: themed('surface-overlay'),
		}),
		videoPlayerControlsVisible: { true: { opacity: 1 }, false: { opacity: 0, visibility: 'hidden' } },
		videoPlayerSeek: webDefaults({
			render: 'div',
			position: 'relative',
			height: size('x16'),
			marginInline: space('x8'),
			marginTop: space('x4'),
		}),
		videoPlayerSeekLine: webDefaults({ render: 'div', position: 'absolute', start: 0, end: 0, top: 6, height: size('x4') }),
		videoPlayerSeekFocusRing: focusRing,
		videoPlayerSeekInput: seekInput,
		videoPlayerButtons: webDefaults({ render: 'div', display: 'flex', alignItems: 'center' }),
		videoPlayerTime: textFrame({
			render: 'span',
			flexGrow: 1,
			paddingInline: space('x4'),
			overflow: 'hidden',
			textOverflow: 'ellipsis',
			whiteSpace: 'nowrap',
			...fontScale('c1'),
		}),
	},
	VideoPlayerSeekTrack: {
		videoPlayerSeekBase: webDefaults({
			render: 'div',
			position: 'absolute',
			...fill,
			borderRadius: radius('full'),
			backgroundColor: themed('badge-background-level-1'),
			opacity: 0.5,
		}),
		videoPlayerSeekFill: webDefaults({ render: 'div', position: 'absolute', top: 0, bottom: 0, start: 0, borderRadius: radius('full') }),
		videoPlayerSeekFillTones: {
			buffered: { backgroundColor: themed('badge-background-level-1') },
			played: { backgroundColor: themed('stroke-highlight') },
		},
	},
	VideoPlayerThumb: {
		videoPlayerThumb: webDefaults({
			render: 'div',
			position: 'absolute',
			top: -4,
			width: size('x12'),
			height: size('x12'),
			marginInlineStart: -6,
			borderRadius: radius('full'),
			backgroundColor: themed('stroke-highlight'),
			pointerEvents: 'none',
		}),
	},
	VideoPlayerVolume: {
		// Keeps the mute button whole when the row runs out of room: the slider and the time give way
		videoPlayerVolume: webDefaults({ render: 'div', display: 'flex', alignItems: 'center', minWidth: size('x32') }),
		videoPlayerVolumeSlot: webDefaults({ render: 'div', position: 'relative', minWidth: 0, height: size('x16') }),
		videoPlayerVolumeSlotExpanded: {
			true: { width: size('x64'), marginInline: space('x8'), opacity: 1 },
			false: { width: 0, opacity: 0, overflow: 'hidden' },
		},
		videoPlayerVolumeLine: webDefaults({ render: 'div', position: 'absolute', start: 0, end: 0, top: 6, height: size('x4') }),
		videoPlayerVolumeBase: webDefaults({
			render: 'div',
			position: 'absolute',
			...fill,
			borderRadius: radius('full'),
			backgroundColor: themed('font-pure-white'),
			opacity: 0.4,
		}),
		videoPlayerVolumeFill: webDefaults({
			render: 'div',
			position: 'absolute',
			top: 0,
			bottom: 0,
			start: 0,
			borderRadius: radius('full'),
			backgroundColor: themed('stroke-highlight'),
		}),
		videoPlayerVolumeFocusRing: focusRing,
		videoPlayerVolumeInput: seekInput,
	},
	VideoPlayerButton: {
		// Text-based: the speed button holds its label as text
		videoPlayerButton: textFrame({
			render: 'button',
			display: 'inline-flex',
			flexShrink: 0,
			alignItems: 'center',
			justifyContent: 'center',
			padding: 0,
			color: themed('font-pure-white'),
			cursor: 'pointer',
			outlineStyle: 'none',
			borderWidth: 1,
			borderStyle: 'solid',
			borderColor: { 'default': 'transparent', 'focus-visible': themed('stroke-highlight') },
			boxShadow: { 'default': 'none', 'focus-visible': `0 0 0 2px ${themed('stroke-extra-light-highlight')}` },
		}),
		// The speed button keeps its border when focused, as the important border color it had did
		videoPlayerButtonKinds: {
			// Darkens under the pointer, which keeps the white icon legible over a light video
			start: {
				width: size('x48'),
				height: size('x48'),
				borderRadius: radius('full'),
				backgroundColor: { default: themed('surface-overlay'), hover: darkened(40), press: darkened(60) },
			},
			speed: {
				width: size('x40'),
				height: size('x24'),
				marginInline: space('x4'),
				borderRadius: radius('medium'),
				backgroundColor: { default: 'transparent', hover: veil(16), press: veil(28) },
				borderColor: { 'default': themed('stroke-extra-light'), 'focus-visible': themed('stroke-extra-light') },
				...fontScale('c2'),
			},
		},
	},
};

const directory = join(import.meta.dirname, '../../src/components/VideoPlayer');

const targets: Target[] = Object.entries(parts).map(([part, constants]) => ({
	file: join(directory, `${part}.tsx`),
	generate: () =>
		Object.entries(constants)
			.map(([name, value]) => constant(name, value))
			.join('\n\n'),
}));

export default targets;
