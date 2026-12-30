import { MarkupHeading } from '@rocket.chat/fuselage';
import type * as MessageParser from '@rocket.chat/message-parser';

import InlineElements from '../elements/InlineElements.js';

export type HeadingBlockProps = {
	children?: MessageParser.Inlines[];
	level?: 1 | 2 | 3 | 4;
};

const HeadingBlock = ({ children = [], level = 1 }: HeadingBlockProps) => (
	<MarkupHeading level={level}>
		<InlineElements>{children}</InlineElements>
	</MarkupHeading>
);

export default HeadingBlock;
