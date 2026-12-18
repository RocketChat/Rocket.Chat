import { css } from '@rocket.chat/css-in-js';
import { Box, Palette, Table, TableBody, TableCell, TableHead, TableRow } from '@rocket.chat/fuselage';
import type * as MessageParser from '@rocket.chat/message-parser';

import InlineElements from '../elements/InlineElements';

export type TableBlockProps = {
	header: MessageParser.TableCell[];
	rows: MessageParser.TableRow[];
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

// Wide tables scroll inside the message instead of stretching it; the outer border hints that they scroll.
const tableContainerStyle = css`
	overflow-x: auto;
	inline-size: fit-content;
	max-inline-size: 100%;
	border: 1px solid ${Palette.stroke['stroke-light']};
	border-radius: 4px;
	font-variant-numeric: tabular-nums;
`;

const TableBlock = ({ header, rows }: TableBlockProps) => (
	<Box className={tableContainerStyle}>
		<Table striped fixed={false}>
			<TableHead>
				<TableRow>
					{header.map((cell, index) => (
						<TableCell key={index} align={toAlign(cell.align)}>
							<InlineElements>{cell.value}</InlineElements>
						</TableCell>
					))}
				</TableRow>
			</TableHead>
			<TableBody>
				{rows.map((row, rowIndex) => (
					<TableRow key={rowIndex}>
						{row.value.map((cell, cellIndex) => (
							<TableCell key={cellIndex} align={toAlign(cell.align)}>
								<InlineElements>{cell.value}</InlineElements>
							</TableCell>
						))}
					</TableRow>
				))}
			</TableBody>
		</Table>
	</Box>
);

export default TableBlock;
