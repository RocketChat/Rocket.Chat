import { Box, Text } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type TableIdentityCellProps = {
	/** An avatar or an icon shown before the name. */
	media?: ReactNode;
	title: ReactNode;
	/** An icon before the name, such as the room's type. */
	titleIcon?: ReactNode;
	/** A quieter line under the name, such as the username. */
	subtitle?: ReactNode;
	/** Shown under the name and subtitle, such as a row of tags. */
	children?: ReactNode;
};

/**
 * Who or what a table row is about: an optional avatar or icon, the name, and a quieter line under it.
 */
const TableIdentityCell = ({ media, title, titleIcon, subtitle, children }: TableIdentityCellProps) => {
	const name = (
		<Text fontScale='p2m' color='default' truncate>
			{title}
		</Text>
	);

	return (
		<Box display='flex' alignItems='center' gap='x8' withTruncatedText>
			{media && (
				<Box display='flex' alignItems='center' gap='x8' flexShrink={0}>
					{media}
				</Box>
			)}
			<Box display='flex' flexDirection='column' rowGap='x4' withTruncatedText>
				<div>
					{titleIcon ? (
						<Box display='flex' alignItems='center' gap='x4' color='hint' withTruncatedText>
							{titleIcon}
							{name}
						</Box>
					) : (
						name
					)}
					{subtitle && (
						<Text fontScale='p2' color='hint' truncate>
							{subtitle}
						</Text>
					)}
				</div>
				{children}
			</Box>
		</Box>
	);
};

export default TableIdentityCell;
