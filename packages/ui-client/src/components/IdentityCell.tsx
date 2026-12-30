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
	/** Shows the whole name and subtitle on as many lines as they need, for when cutting them could hide which one it is. */
	multiline?: boolean;
};

/**
 * Who or what something is about, such as a table row or the signed-in account: an optional avatar or icon, the name, and a quieter line under it.
 */
const IdentityCell = ({ media, title, titleIcon, titleAddon, subtitle, children, multiline = false }: IdentityCellProps) => {
	const name = (
		<Text fontScale='p2m' color='default' truncate={!multiline} breakWords={multiline}>
			{title}
		</Text>
	);

	return (
		<Box display='flex' alignItems='center' gap='x8' minWidth={0} withTruncatedText={!multiline}>
			{media && (
				<Box display='flex' alignItems='center' gap='x8' flexShrink={0}>
					{media}
				</Box>
			)}
			<Box display='flex' flexDirection='column' rowGap='x4' minWidth={0} withTruncatedText={!multiline}>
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
						<Text fontScale='p2' color='hint' truncate={!multiline} breakWords={multiline}>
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
