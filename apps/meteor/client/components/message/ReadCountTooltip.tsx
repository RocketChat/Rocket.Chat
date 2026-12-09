import { Box } from '@rocket.chat/fuselage';
import type { ReactElement } from 'react';
import { useContext } from 'react';
import { useTranslation } from 'react-i18next';

import { normalizeUsername } from '../../../lib/utils/normalizeUsername';
import { MessageListContext } from './list/MessageListContext';

type ReadCountTooltipProps = {
	readers: Array<{ _id: string; name?: string | null; username?: string | null }>;
	onTooltipMouseEnter: () => void;
	onTooltipMouseLeave: () => void;
};

export const ReadCountTooltip = ({
	readers,
	onTooltipMouseEnter,
	onTooltipMouseLeave,
}: ReadCountTooltipProps): ReactElement => {
	const { t } = useTranslation();
	const { showRealName } = useContext(MessageListContext);

	const labelFor = (reader: { name?: string | null; username?: string | null }): string => {
		if (showRealName && reader.name) {
			return reader.name;
		}

		if (reader.username) {
			return normalizeUsername(reader.username);
		}

		return reader.name ?? t('Mentions_removed_user_label');
	};

	return (
		<Box
			maxWidth='x300'
			display='flex'
			flexDirection='column'
			gap={4}
			onMouseEnter={onTooltipMouseEnter}
			onMouseLeave={onTooltipMouseLeave}
			onWheel={(e): void => {
				e.stopPropagation();
			}}
			style={{ pointerEvents: 'auto', userSelect: 'text' }}
		>
			<Box
				display='flex'
				flexDirection='column'
				gap={2}
				maxHeight='x120'
				minHeight={0}
				overflowY='auto'
				paddingInlineStart={4}
				onWheel={(e): void => {
					e.stopPropagation();
				}}
				style={{ overscrollBehavior: 'contain' }}
			>
				{readers.map((reader) => (
					<Box key={reader._id} fontScale='p2'>
						{labelFor(reader)}
					</Box>
				))}
			</Box>
		</Box>
	);
};
