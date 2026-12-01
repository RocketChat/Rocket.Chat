import { join } from 'node:path';

import { constant, textPart, truncated, viewPart } from './lib/messageFrames.mts';
import type { Target } from './lib/target.mts';
import { fontScale, percent, radius, size, space, themed } from './lib/tokens.mts';

const component = (file: string) => join(import.meta.dirname, '../../src/components/Message/MessageGenericPreview', file);

const generateImage = () =>
	constant('messageGenericPreviewImageFrame', viewPart({ width: 'fit-content', maxWidth: 'inherit', maxHeight: 'inherit', cursor: 'pointer' }));

export default [
	{
		file: component('MessageGenericPreview.tsx'),
		generate: () =>
			constant(
				'messageGenericPreviewFrame',
				viewPart({
					overflow: 'hidden',
					color: themed('font-secondary-info'),
					borderWidth: 1,
					borderStyle: 'solid',
					borderColor: themed('stroke-extra-light'),
					borderRadius: radius('medium'),
					backgroundColor: themed('surface-tint'),
					fontSize: 0,
				}),
			),
	},
	{
		file: component('MessageGenericPreviewContent.tsx'),
		generate: () =>
			[
				constant('messageGenericPreviewContentFrame', viewPart({ flexDirection: 'row' })),
				constant(
					'messageGenericPreviewContentWrapperFrame',
					viewPart({
						...truncated,
						justifyContent: 'center',
						flexGrow: 1,
						paddingBlock: space('x8'),
						paddingInline: space('x16'),
					}),
				),
			].join('\n'),
	},
	{
		file: component('MessageGenericPreviewCoverImage.tsx'),
		generate: () =>
			constant('messageGenericPreviewCoverImageFrame', viewPart({ overflow: 'hidden', width: percent(100), height: percent(100) })),
	},
	{
		file: component('MessageGenericPreviewCoverImage.native.tsx'),
		// An Image has no flex item behavior to restate, and its box comes from the aspect ratio the part sets
		generate: () => constant('messageGenericPreviewCoverImageFrame', { overflow: 'hidden', width: percent(100) }),
	},
	{
		file: component('MessageGenericPreviewDescription.tsx'),
		generate: () =>
			[
				constant(
					'messageGenericPreviewDescriptionFrame',
					textPart({
						...fontScale('c1'),
						marginBlockEnd: space('x4'),
						whiteSpace: 'normal',
						color: themed('font-default'),
					}),
				),
				// The box orientation and the line count are not typed style props: the web part sets them inline
				constant('messageGenericPreviewDescriptionClamp', { display: '-webkit-box', overflow: 'hidden' }),
				constant('messageGenericPreviewDescriptionTruncate', truncated),
			].join('\n'),
	},
	{
		file: component('MessageGenericPreviewFooter.tsx'),
		generate: () =>
			constant(
				'messageGenericPreviewFooterFrame',
				textPart({ ...truncated, ...fontScale('c1'), width: percent(100), color: themed('font-secondary-info') }),
			),
	},
	{
		file: component('MessageGenericPreviewIcon.tsx'),
		generate: () =>
			[
				constant(
					'messageGenericPreviewIconFrame',
					viewPart({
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
				),
				constant(
					'messageGenericPreviewIconTitleFrame',
					textPart({ ...truncated, ...fontScale('micro'), maxWidth: size('x40'), color: themed('font-default') }),
				),
			].join('\n'),
	},
	{ file: component('MessageGenericPreviewImage.tsx'), generate: generateImage },
	{ file: component('MessageGenericPreviewImage.native.tsx'), generate: generateImage },
	{
		file: component('MessageGenericPreviewThumb.tsx'),
		generate: () => constant('messageGenericPreviewThumbFrame', viewPart({ width: 96, height: 96, flexShrink: 0 })),
	},
	{
		file: component('MessageGenericPreviewTitle.tsx'),
		generate: () =>
			constant(
				'messageGenericPreviewTitleFrame',
				textPart({ ...truncated, ...fontScale('p2'), display: 'block', marginBlockEnd: space('x4'), color: themed('font-default') }),
			),
	},
] satisfies Target[];
