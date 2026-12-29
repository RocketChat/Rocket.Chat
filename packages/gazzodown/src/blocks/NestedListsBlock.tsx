import type * as MessageParser from '@rocket.chat/message-parser';
import { createContext } from 'react';

import Markup from '../Markup.js';

/** Tells the lists rendered inside an item that they are nested in it. */
export const NestedListContext = createContext(false);

type NestedListsBlockProps = {
	lists: MessageParser.NestedList[];
};

const NestedListsBlock = ({ lists }: NestedListsBlockProps) => (
	<NestedListContext.Provider value>
		<Markup tokens={lists} />
	</NestedListContext.Provider>
);

export default NestedListsBlock;
