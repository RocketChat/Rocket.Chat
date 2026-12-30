import { Box, Text } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type IdentityCellProps = {
	/** An avatar or an icon shown before the name. */
	media?: ReactNode;
	title: ReactNode;
	/** An icon before the name, such as the room's type. */
	titleIcon?: ReactNode;
	/** Shown after the name on its line and never cut, such as the room's tags; the name truncates first. */
	titleAddon?: ReactNode;
	/** A quieter line under the name, such as the username. */
	subtitle?: ReactNode;
	/** Shown under the name and subtitle, such as a row of tags. */
	children?: ReactNode;
};

/**
 * Who or what something is about, such as a table row or the signed-in account: an optional avatar or icon, the name, and a quieter line under it.
 */
const IdentityCell = ({ media, title, titleIcon, titleAddon, subtitle, children }: IdentityCellProps) => {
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
					{titleIcon || titleAddon ? (
						<Box display='flex' alignItems='center' gap='x4' withTruncatedText>
							{titleIcon && (
								<Box display='flex' color='hint' flexShrink={0}>
									{titleIcon}
								</Box>
							)}
							{name}
							{titleAddon && (
								<Box display='flex' flexShrink={0}>
									{titleAddon}
								</Box>
							)}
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

export default IdentityCell;
