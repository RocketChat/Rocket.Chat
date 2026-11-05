import { MarkupList, MarkupListItem } from '@rocket.chat/fuselage';
import type * as MessageParser from '@rocket.chat/message-parser';
import { useContext } from 'react';

import InlineElements from '../elements/InlineElements.js';
import NestedListsBlock, { NestedListContext } from './NestedListsBlock.js';

export type OrderedListBlockProps = {
	items: MessageParser.ListItem[];
};

const OrderedListBlock = ({ items }: OrderedListBlockProps) => {
	const nested = useContext(NestedListContext);

	return (
		<MarkupList kind='ordered' nested={nested}>
			{items.map(({ value, number, nested: nestedLists }, index) => (
				<MarkupListItem key={index} value={number}>
					<InlineElements>{value}</InlineElements>
					{nestedLists && <NestedListsBlock lists={nestedLists} />}
				</MarkupListItem>
			))}
		</MarkupList>
	);
};

export default OrderedListBlock;
