import { Text } from '@rocket.chat/fuselage';

export type TableTimestampProps = {
	/** The formatted date and time. */
	date: string;
	/** How long ago it was, such as "3 hours ago". */
	relative: string;
};

/**
 * A date in a table cell, with how long ago it was on the line under it.
 */
const TableTimestamp = ({ date, relative }: TableTimestampProps) => (
	<>
		<Text fontScale='p2m' color='default' truncate>
			{date}
		</Text>
		<Text truncate>{relative}</Text>
	</>
);

export default TableTimestamp;
