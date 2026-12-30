import { MarkupTable, MarkupTableCell, MarkupTableRow } from '@rocket.chat/fuselage';
import type * as MessageParser from '@rocket.chat/message-parser';

import InlineElements from '../elements/InlineElements.js';

export type TableBlockProps = {
	header: MessageParser.TableCell[];
	rows: MessageParser.TableRow[];
	spacedBefore: boolean;
	spacedAfter: boolean;
};

// Explicit mapping (not an object lookup) so a crafted AST align like `__proto__`
// or `toString` can never resolve to an inherited value.
const toAlign = (align: MessageParser.TableCell['align']): 'start' | 'center' | 'end' | undefined => {
	switch (align) {
		case 'left':
			return 'start';
		case 'center':
			return 'center';
		case 'right':
			return 'end';
		default:
			return undefined;
	}
};

const TableBlock = ({ header, rows, spacedBefore, spacedAfter }: TableBlockProps) => (
	<MarkupTable
		spacedBefore={spacedBefore}
		spacedAfter={spacedAfter}
		head={
			<MarkupTableRow>
				{header.map((cell, index) => (
					<MarkupTableCell key={index} align={toAlign(cell.align)}>
						<InlineElements>{cell.value}</InlineElements>
					</MarkupTableCell>
				))}
			</MarkupTableRow>
		}
	>
		{rows.map((row, rowIndex) => (
			<MarkupTableRow key={rowIndex} tinted={rowIndex % 2 === 1}>
				{row.value.map((cell, cellIndex) => (
					<MarkupTableCell key={cellIndex} align={toAlign(cell.align)}>
						<InlineElements>{cell.value}</InlineElements>
					</MarkupTableCell>
				))}
			</MarkupTableRow>
		))}
	</MarkupTable>
);

export default TableBlock;
