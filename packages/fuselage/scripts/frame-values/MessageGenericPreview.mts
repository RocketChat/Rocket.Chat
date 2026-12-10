import { join } from 'node:path';

import { boxDefaults } from './lib/boxDefaults.mts';
import { literal } from './lib/literal.mts';
import type { Value } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { textFrameDefaults } from './lib/textFrameDefaults.mts';
import { fontScale, offScale, percent, radius, rem, size, space, themed } from './lib/tokens.mts';

const constant = (name: string, value: Value) => `const ${name} = ${literal(value)} as const;`;

// A Text frame states the View defaults it does not set itself, so the runtime and the zero build agree, and keeps the
// browser's flex defaults, as the stylesheet left them
const text = (frame: Record<string, Value>) => ({ ...textFrameDefaults(frame), alignItems: 'normal', flexDirection: 'row', ...frame });

// One line, cut with an ellipsis
const truncated = {
	overflow: 'hidden',
	whiteSpace: 'nowrap',
	// A Text frame breaks words by default in the zero build and not in the runtime one
	wordWrap: 'normal',
	textOverflow: 'ellipsis',
};

const generateRoot = () =>
	constant(
		'messageGenericPreviewFrame',
		text({
			render: 'div',
			display: 'flex',
			flexDirection: 'column',
			flexShrink: 1,
			minWidth: 'auto',
			minHeight: 'auto',
			overflow: 'hidden',
			color: themed('font-secondary-info'),
			borderWidth: offScale(1),
			borderStyle: 'solid',
			borderColor: themed('stroke-extra-light'),
			borderRadius: radius('medium'),
			backgroundColor: themed('surface-tint'),
			fontFamily: 'inherit',
			// Whatever the preview holds without a part of its own takes no room: an image sits on no line box
			fontSize: 0,
		}),
	);

const generateContent = () =>
	[
		constant('messageGenericPreviewContentFrame', { ...boxDefaults, render: 'div', display: 'flex' }),
		constant(
			'messageGenericPreviewContentWrapper',
			text({
				render: 'div',
				...truncated,
				color: themed('font-default'),
				display: 'flex',
				flexDirection: 'column',
				justifyContent: 'center',
				flexGrow: 1,
				flexShrink: 1,
				minWidth: 'auto',
				minHeight: 'auto',
				paddingBlock: space('x8'),
				paddingInline: space('x16'),
				fontFamily: 'inherit',
			}),
		),
	].join('\n\n');

const generateCoverImage = () =>
	[
		constant('messageGenericPreviewCoverFrame', {
			...boxDefaults,
			render: 'div',
			display: 'block',
			overflow: 'hidden',
			width: percent(100),
			height: percent(100),
			maxWidth: percent(100),
			backgroundRepeat: 'no-repeat',
			backgroundPosition: percent(50),
			backgroundSize: 'cover',
		}),
		// Its top padding, a share of the width, gives the cover the height of the image's aspect ratio
		constant('messageGenericPreviewCoverRatio', { ...boxDefaults, render: 'div', display: 'block' }),
	].join('\n\n');

const generateTitle = () =>
	[
		constant(
			'messageGenericPreviewTitleFrame',
			text({
				...truncated,
				display: 'block',
				flexShrink: 1,
				minWidth: 'auto',
				minHeight: 'auto',
				marginBlockEnd: space('x4'),
				color: themed('font-default'),
				fontFamily: 'inherit',
				...fontScale('p2'),
			}),
		),
		// A link takes the link color in every state, and the focus look links have
		constant('messageGenericPreviewTitleLinks', {
			text: {},
			link: {
				color: themed('font-info'),
				textDecoration: { 'focus-visible': 'none' },
				borderRadius: { 'focus-visible': radius('small') },
				outlineColor: { 'focus-visible': themed('stroke-highlight') },
				outlineStyle: { 'focus-visible': 'solid' },
				outlineWidth: { 'focus-visible': offScale(1) },
				outlineOffset: { 'focus-visible': 0 },
				boxShadow: { 'focus-visible': `0 0 0 2px ${themed('stroke-extra-light-highlight')}` },
			},
		}),
	].join('\n\n');

const generateDescription = () =>
	[
		constant(
			'messageGenericPreviewDescriptionFrame',
			text({
				render: 'div',
				flexShrink: 1,
				minWidth: 'auto',
				minHeight: 'auto',
				overflow: 'hidden',
				marginBlockEnd: space('x4'),
				// A Text frame breaks words by default in the zero build and not in the runtime one
				wordWrap: 'normal',
				color: themed('font-default'),
				fontFamily: 'inherit',
				...fontScale('c1'),
			}),
		),
		// One line cut with an ellipsis, or up to two lines
		constant('messageGenericPreviewDescriptionLines', {
			single: { display: 'block', whiteSpace: 'nowrap', textOverflow: 'ellipsis' },
			clamp: { display: '-webkit-box', whiteSpace: 'normal' },
		}),
	].join('\n\n');

const generateFooter = () =>
	constant(
		'messageGenericPreviewFooterFrame',
		text({
			render: 'div',
			...truncated,
			display: 'block',
			flexShrink: 1,
			minWidth: 'auto',
			minHeight: 'auto',
			width: percent(100),
			color: themed('font-secondary-info'),
			fontFamily: 'inherit',
			...fontScale('c1'),
		}),
	);

const generateThumb = () =>
	constant('messageGenericPreviewThumbFrame', {
		...boxDefaults,
		render: 'div',
		display: 'block',
		flexShrink: 0,
		width: rem(96),
		height: rem(96),
	});

const generateImage = () =>
	constant('messageGenericPreviewImageFrame', {
		...boxDefaults,
		render: 'img',
		display: 'inline',
		width: 'fit-content',
		maxWidth: 'inherit',
		maxHeight: 'inherit',
		cursor: 'pointer',
	});

const generateIcon = () =>
	[
		constant('messageGenericPreviewIconFrame', {
			...boxDefaults,
			render: 'div',
			display: 'flex',
			flexDirection: 'column',
			justifyContent: 'center',
			alignItems: 'center',
			flexShrink: 0,
			alignSelf: 'center',
			width: size('x48'),
			height: size('x52'),
			marginBlock: space('x12'),
			marginInlineStart: space('x16'),
			color: themed('font-default'),
			borderRadius: radius('medium'),
			backgroundColor: themed('surface-neutral'),
		}),
		constant(
			'messageGenericPreviewIconTitle',
			text({
				render: 'div',
				...truncated,
				display: 'block',
				flexShrink: 1,
				minWidth: 'auto',
				minHeight: 'auto',
				maxWidth: size('x40'),
				color: themed('font-default'),
				fontFamily: 'inherit',
				...fontScale('micro'),
			}),
		),
	].join('\n\n');

const directory = join(import.meta.dirname, '../../src/components/Message/MessageGenericPreview');

export default [
	{ file: join(directory, 'MessageGenericPreview.tsx'), generate: generateRoot },
	{ file: join(directory, 'MessageGenericPreviewContent.tsx'), generate: generateContent },
	{ file: join(directory, 'MessageGenericPreviewCoverImage.tsx'), generate: generateCoverImage },
	{ file: join(directory, 'MessageGenericPreviewTitle.tsx'), generate: generateTitle },
	{ file: join(directory, 'MessageGenericPreviewDescription.tsx'), generate: generateDescription },
	{ file: join(directory, 'MessageGenericPreviewFooter.tsx'), generate: generateFooter },
	{ file: join(directory, 'MessageGenericPreviewThumb.tsx'), generate: generateThumb },
	{ file: join(directory, 'MessageGenericPreviewImage.tsx'), generate: generateImage },
	{ file: join(directory, 'MessageGenericPreviewIcon.tsx'), generate: generateIcon },
] satisfies Target[];
