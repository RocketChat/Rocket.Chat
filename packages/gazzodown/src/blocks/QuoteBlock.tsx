import { MarkupQuote } from '@rocket.chat/fuselage';
import type * as MessageParser from '@rocket.chat/message-parser';

import ParagraphBlock from './ParagraphBlock.js';

export type QuoteBlockProps = {
	children: MessageParser.Paragraph[];
};

const QuoteBlock = ({ children }: QuoteBlockProps) => (
	<MarkupQuote>
		{children.map((paragraph, index) => (
			<ParagraphBlock key={index}>{paragraph.value}</ParagraphBlock>
		))}
	</MarkupQuote>
);

export default QuoteBlock;
