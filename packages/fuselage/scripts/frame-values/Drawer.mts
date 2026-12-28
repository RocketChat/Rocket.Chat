import { join } from 'node:path';

import { literal } from './lib/literal.mts';
import type { Value } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { duration, easing, fraction, percent, themed, zIndex } from './lib/tokens.mts';
import { webDefaults } from './lib/webDefaults.mts';

const constant = (name: string, value: Value) => `const ${name} = ${literal(value)} as const;`;

const generate = () => {
	// One column that shrinks from the content's width to nothing as the drawer closes. The column sits against the edge
	// that faces the content and the panel overflows toward the other one, where the drawer clips it, so it looks as if
	// it slides out, in either text direction, with no transform.
	const drawer = webDefaults({
		render: 'div',
		display: 'grid',
		gridTemplateColumns: fraction(1),
		overflow: 'hidden',
		flexShrink: 0,
		visibility: 'visible',
		transitionProperty: { default: 'grid-template-columns, visibility', reducedMotion: 'none' },
		transitionDuration: duration('long'),
		transitionTimingFunction: easing('standard'),
	});

	// `visibility` turns hidden only once the column has shut, which takes the closed panel out of the tab order and the
	// accessibility tree. The compiled frame keeps a variant's transition as one class holding its last property only,
	// so the variant changes no transition.
	const closed = { gridTemplateColumns: fraction(0), visibility: 'hidden' };

	// A modal drawer takes the focus itself only to start the focus trap; it is not a control, so it shows no ring
	const overlay = {
		outlineStyle: 'none',
		position: 'absolute',
		insetBlock: 0,
		zIndex: zIndex('overlay'),
		boxShadow: `0px 0px 2px 0px ${themed('shadow-elevation-2x')}, 0px 0px 12px 0px ${themed('shadow-elevation-2y')}`,
	};

	// The column against the edge that faces the content: the end of the line for a drawer at the start
	const placements = {
		'inline-start': { justifyContent: 'end' },
		'inline-end': { justifyContent: 'start' },
		'overlay-start': { ...overlay, justifyContent: 'end', insetInlineStart: 0 },
		'overlay-end': { ...overlay, justifyContent: 'start', insetInlineEnd: 0 },
	};

	// The column's only cell: it may get narrower than the panel, which then overflows it, and it is never taller than
	// the drawer, so what the panel holds scrolls inside it
	const clip = webDefaults({ render: 'div', display: 'flex', minWidth: 0, minHeight: 0 });

	const clipPositions = { start: { justifyContent: 'flex-end' }, end: { justifyContent: 'flex-start' } };

	// The panel keeps its width while the column shrinks; what it holds paints its own surface
	const panel = webDefaults({
		render: 'div',
		display: 'flex',
		flexDirection: 'column',
		flexShrink: 0,
		height: percent(100),
	});

	return [
		constant('drawerFrame', drawer),
		constant('drawerClosed', closed),
		constant('drawerPlacements', placements),
		constant('clipFrame', clip),
		constant('clipPositions', clipPositions),
		constant('panelFrame', panel),
	].join('\n\n');
};

const targets: Target[] = [{ file: join(import.meta.dirname, '../../src/components/Drawer/Drawer.tsx'), generate }];

export default targets;
