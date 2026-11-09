import { Children, useContext } from 'react';
import { View } from 'react-native';

import type { MarkupTableRowContract } from './Markup.contract.js';
import { MarkupTableColumnContext, MarkupTableNativeContext } from './MarkupTable.native.js';

export type MarkupTableRowProps = MarkupTableRowContract & { id?: string; className?: string };

/** A row of a table of rendered Markdown. */
const MarkupTableRow = ({ tinted, children, testID }: MarkupTableRowProps) => {
	const { colors } = useContext(MarkupTableNativeContext);
	const cells = Children.toArray(children);

	return (
		<View testID={testID} style={{ flexDirection: 'row', backgroundColor: tinted ? colors.surface.tint : colors.surface.light }}>
			{cells.map((cell, index) => (
				<MarkupTableColumnContext.Provider key={index} value={{ index, last: index === cells.length - 1 }}>
					{cell}
				</MarkupTableColumnContext.Provider>
			))}
		</View>
	);
};

export default MarkupTableRow;
