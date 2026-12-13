import { join } from 'node:path';

import { literal } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { textFrameDefaults } from './lib/textFrameDefaults.mts';
import { radius, themed } from './lib/tokens.mts';

const generate = () => {
	const frame = {
		render: 'button',
		display: 'inline',
		flexDirection: 'row',
		alignItems: 'normal',
		flexShrink: 1,
		minWidth: 'auto',
		minHeight: 'auto',
		margin: 0,
		padding: 0,
		borderWidth: 0,
		borderStyle: 'none',
		borderColor: 'currentcolor',
		backgroundColor: 'transparent',
		outlineStyle: 'none',
	};

	const enabled = {
		cursor: 'pointer',
		color: themed('font-info'),
		textDecorationLine: { 'default': 'underline', 'focus-visible': 'none' },
		borderRadius: { 'focus-visible': radius('small') },
		outlineColor: { 'focus-visible': themed('stroke-highlight') },
		outlineStyle: { 'default': 'none', 'focus-visible': 'solid' },
		outlineWidth: { 'focus-visible': 1 },
		outlineOffset: { 'focus-visible': 0 },
		boxShadow: { 'focus-visible': `0 0 0 2px ${themed('stroke-extra-light-highlight')}` },
	};

	const disabled = { cursor: 'default', color: themed('font-disabled'), textDecorationLine: 'none' };

	return [
		`const linkButtonFrame = ${literal({ ...textFrameDefaults(frame), ...frame })} as const;`,
		`const linkButtonEnabled = ${literal(enabled)} as const;`,
		`const linkButtonDisabled = ${literal(disabled)} as const;`,
	].join('\n\n');
};

const targets: Target[] = [{ file: join(import.meta.dirname, '../../src/components/LinkButton/LinkButton.tsx'), generate }];

export default targets;
