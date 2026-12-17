import type { ReactNode } from 'react';

import type { TestAttributes } from '../../types/Attributes.contract';

/** A part of rendered Markdown that only holds content. */
export type MarkupPartContract = TestAttributes & {
	children?: ReactNode;
};

export type MarkupListContract = MarkupPartContract & {
	/** What marks the items: a bullet, their number, or nothing for task items that bring a check box. */
	kind: 'unordered' | 'ordered' | 'tasks';
	/** A list inside an item of another: indented under it instead of spaced from the item above. */
	nested?: boolean;
};

export type MarkupListItemContract = MarkupPartContract & {
	/** The number of an item of an ordered list. */
	value?: number;
};

export type MarkupHeadingContract = MarkupPartContract & {
	level: 1 | 2 | 3 | 4;
};
