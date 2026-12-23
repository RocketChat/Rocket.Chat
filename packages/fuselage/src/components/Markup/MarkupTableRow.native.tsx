import { Children } from 'react';

import { styled, View } from '../../primitives';
import type { MarkupTableRowContract } from './Markup.contract';
import { MarkupTableColumnContext } from './MarkupTable.native';

export type MarkupTableRowProps = MarkupTableRowContract & { id?: string; className?: string };

const MarkupTableRowFrame = styled(View, {
	flexDirection: 'row',
	variants: {
		look: { plain: { backgroundColor: 'rcx-surface-light' }, tinted: { backgroundColor: 'rcx-surface-tint' } },
	},
});

/** A row of a table of rendered Markdown. */
const MarkupTableRow = ({ tinted, children, testID }: MarkupTableRowProps) => {
	const cells = Children.toArray(children);

	return (
		<MarkupTableRowFrame testID={testID} look={tinted ? 'tinted' : 'plain'}>
			{cells.map((cell, index) => (
				<MarkupTableColumnContext.Provider key={index} value={{ index, last: index === cells.length - 1 }}>
					{cell}
				</MarkupTableColumnContext.Provider>
			))}
		</MarkupTableRowFrame>
	);
};

export default MarkupTableRow;
