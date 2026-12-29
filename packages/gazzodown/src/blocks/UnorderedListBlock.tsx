import { MarkupList, MarkupListItem } from '@rocket.chat/fuselage';
import type * as MessageParser from '@rocket.chat/message-parser';
import { useContext } from 'react';

import InlineElements from '../elements/InlineElements.js';
import NestedListsBlock, { NestedListContext } from './NestedListsBlock.js';

export type UnorderedListBlockProps = {
	items: MessageParser.ListItem[];
};

const UnorderedListBlock = ({ items }: UnorderedListBlockProps) => {
	const nested = useContext(NestedListContext);

	return (
		<MarkupList kind='unordered' nested={nested}>
			{items.map((item, index) => (
				<MarkupListItem key={index}>
					<InlineElements>{item.value}</InlineElements>
					{item.nested && <NestedListsBlock lists={item.nested} />}
				</MarkupListItem>
			))}
		</MarkupList>
	);
};

export default UnorderedListBlock;
