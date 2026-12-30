import * as z from 'zod';

import type { BlockLimitOptions } from './blockLimits.js';
import { checkBlockLimits, maxBlocksPerMessage } from './blockLimits.js';
import { LayoutBlockSchema } from './LayoutBlock.js';
import { withElementIds } from './withElementIds.js';

export type LayoutBlockError = {
	/** Where the mismatch is, as `$input[0].elements[1].text`. */
	path: string;
	/** The type the value should have had there. */
	expected: string;
};

const toPath = (path: PropertyKey[]) =>
	path.reduce<string>((acc, segment) => (typeof segment === 'number' ? `${acc}[${segment}]` : `${acc}.${String(segment)}`), '$input');

/**
 * Lists where blocks sent by an app depart from the `LayoutBlock` types or exceed the size limits; an empty list
 * means they match. `maxBlocks` is what the surface allows: `maxBlocksPerMessage` unless it is a view.
 */
export const validateLayoutBlocks = (
	blocks: unknown,
	maxBlocks: number = maxBlocksPerMessage,
	options: BlockLimitOptions = {},
): LayoutBlockError[] => {
	const result = z.array(LayoutBlockSchema).safeParse(withElementIds(blocks));
	const typeErrors = result.success
		? []
		: result.error.issues.map((issue) => ({
				path: toPath(issue.path),
				expected: 'expected' in issue && typeof issue.expected === 'string' ? issue.expected : issue.message,
			}));

	return [...typeErrors, ...checkBlockLimits(blocks, maxBlocks, options)];
};

export { maxBlocksPerMessage, maxBlocksPerView, maxChartsPerMessage } from './blockLimits.js';
