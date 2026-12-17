import { isValidElement } from 'react';
import type { ElementType, ReactNode } from 'react';

import ItemContent from './ItemContent.js';
import { countLines, forEachSlot } from './lines.js';

/**
 * Whether the content among the slots of a row holds more than one line. A component that renders an `ItemContent` for
 * its row passes itself as `content`, and the answer as `multiline`, so the row needs no second render to find out.
 */
export const holdsLines = (children: ReactNode, content: ElementType = ItemContent) => {
	let held = false;
	forEachSlot(children, (child) => {
		held ||= isValidElement<{ children?: ReactNode }>(child) && child.type === content && countLines(child.props.children) > 1;
	});
	return held;
};
