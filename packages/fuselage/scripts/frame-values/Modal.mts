import { join } from 'node:path';

import { literal } from './lib/literal.mts';
import type { Value } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { textFrameDefaults } from './lib/textFrameDefaults.mts';
import { fontScale, offScale, percent, radius, rem, space, themed, zIndex } from './lib/tokens.mts';
import { webDefaults } from './lib/webDefaults.mts';

const component = (file: string) => join(import.meta.dirname, '../../src/components/Modal', file);

const constant = (name: string, value: Value) => `const ${name} = ${literal(value)} as const;`;

const textFrame = (frame: Record<string, Value>) => ({ ...textFrameDefaults(frame), ...frame });

// The space around the header, the footer and the content
const gutter = space('x24');

const generateModal = () => {
	// The dialog only places the surface: on a wide viewport it caps its width and pads around the surface
	const dialog = webDefaults({
		render: 'dialog',
		position: 'static',
		display: 'flex',
		width: percent(100),
		maxWidth: { default: 'none', sm: rem(640) },
		maxHeight: percent(100),
		margin: 'auto',
		padding: { default: 0, sm: space('x16') },
		backgroundColor: 'transparent',
	});

	// The raised surface: elevation 2, with its border
	const inner = webDefaults({
		render: 'div',
		display: 'flex',
		flexDirection: 'column',
		flexGrow: 1,
		width: percent(100),
		minWidth: 0,
		padding: 0,
		color: themed('font-default'),
		borderWidth: 1,
		borderStyle: 'solid',
		borderColor: themed('shadow-elevation-border'),
		borderRadius: radius('large'),
		backgroundColor: themed('surface-light'),
		boxShadow: `0px 0px 2px 0px ${themed('shadow-elevation-2x')}, 0px 0px 12px 0px ${themed('shadow-elevation-2y')}`,
		...fontScale('p2'),
	});

	return [constant('dialogFrame', dialog), constant('dialogHidden', { display: 'none' }), constant('innerFrame', textFrame(inner))].join(
		'\n\n',
	);
};

const generateBackdrop = () =>
	[
		constant(
			'backdropFrame',
			webDefaults({
				render: 'div',
				position: 'fixed',
				zIndex: zIndex('overlay'),
				inset: 0,
				display: 'flex',
				flexDirection: 'column',
				backgroundColor: themed('surface-overlay'),
			}),
		),
		constant('backdropContained', { position: 'absolute' }),
		constant('backdropTransparent', { backgroundColor: 'transparent' }),
	].join('\n\n');

const generateHeader = () =>
	[
		constant('headerFrame', webDefaults({ render: 'header', margin: gutter })),
		constant('headerInnerFrame', textFrame(webDefaults({ render: 'div', display: 'flex', flexWrap: 'nowrap', gap: space('x8') }))),
	].join('\n\n');

const generateHeaderText = () =>
	constant(
		'headerTextFrame',
		textFrame(
			webDefaults({
				render: 'div',
				display: 'flex',
				flexDirection: 'column',
				flexGrow: 1,
				flexShrink: 1,
				overflow: 'hidden',
				textOverflow: 'ellipsis',
				color: themed('font-default'),
			}),
		),
	);

const generateTitle = () =>
	constant(
		'titleFrame',
		textFrame(
			webDefaults({
				render: 'h2',
				margin: 0,
				padding: 0,
				flexGrow: 1,
				flexShrink: 1,
				overflow: 'hidden',
				textOverflow: 'ellipsis',
				whiteSpace: 'nowrap',
				color: themed('font-default'),
				...fontScale('h2'),
			}),
		),
	);

const generateTagline = () =>
	[
		constant('taglineFrame', textFrame(webDefaults({ render: 'div', ...fontScale('c2') }))),
		constant('taglineTones', { default: { color: themed('font-default') }, subtle: { color: themed('font-annotation') } }),
	].join('\n\n');

const generateIcon = () =>
	[
		constant('iconFrame', webDefaults({ render: 'div', display: 'flex', alignItems: 'center', paddingBlock: space('x4') })),
		constant('iconAlignments', { center: {}, end: { alignItems: 'end' } }),
		constant('iconVariants', {
			default: {},
			danger: { color: themed('font-danger') },
			warning: { color: themed('status-font-on-warning') },
			info: { color: themed('font-info') },
			success: { color: themed('status-font-on-success') },
		}),
	].join('\n\n');

const generateHeroImage = () =>
	[
		// The image bleeds over the gutter of the surface on each side
		constant('heroWrapperFrame', webDefaults({ render: 'figure', margin: 0, marginBottom: gutter, marginInline: offScale(-24) })),
		constant('heroImageFrame', webDefaults({ render: 'img', display: 'block', width: percent(100), height: 'auto', objectFit: 'contain' })),
	].join('\n\n');

const generateContentScroller = () => constant('contentFrame', webDefaults({ render: 'div' }));

const generateContent = () =>
	[
		constant('contentWrapperFrame', textFrame(webDefaults({ render: 'div', color: themed('font-default'), marginInline: gutter }))),
		constant('contentWrapperFill', { height: percent(100), paddingBlockEnd: space('x16') }),
	].join('\n\n');

const generateFooter = () =>
	[
		constant(
			'footerFrame',
			textFrame(
				webDefaults({
					render: 'div',
					display: 'flex',
					justifyContent: 'end',
					alignItems: 'center',
					margin: gutter,
					color: themed('font-default'),
				}),
			),
		),
		constant('footerJustify', { 'end': {}, 'space-between': { justifyContent: 'space-between' } }),
	].join('\n\n');

const generateFooterAnnotation = () =>
	constant('footerAnnotationFrame', textFrame(webDefaults({ render: 'div', color: themed('font-secondary-info'), ...fontScale('c1') })));

export default [
	{ file: component('Modal.tsx'), generate: generateModal },
	{ file: component('ModalBackdrop.tsx'), generate: generateBackdrop },
	{ file: component('ModalHeader.tsx'), generate: generateHeader },
	{ file: component('ModalHeaderText.tsx'), generate: generateHeaderText },
	{ file: component('ModalTitle.tsx'), generate: generateTitle },
	{ file: component('ModalTagline.tsx'), generate: generateTagline },
	{ file: component('ModalIcon.tsx'), generate: generateIcon },
	{ file: component('ModalHeroImage.tsx'), generate: generateHeroImage },
	{ file: component('ModalContentScroller.tsx'), generate: generateContentScroller },
	{ file: component('ModalContent.tsx'), generate: generateContent },
	{ file: component('ModalFooter.tsx'), generate: generateFooter },
	{ file: component('ModalFooterAnnotation.tsx'), generate: generateFooterAnnotation },
] satisfies Target[];
