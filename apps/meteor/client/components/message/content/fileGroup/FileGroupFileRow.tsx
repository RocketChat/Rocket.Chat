import { css } from '@rocket.chat/css-in-js';
import { Box, Palette } from '@rocket.chat/fuselage';
import { memo } from 'react';

import FileGroupItemToolbarHolder from './FileGroupItemToolbarHolder';
import { fileGroupItemScope } from './FileGroupItemToolbarReveal';
import type { FileGroupItem } from './getFileGroupItems';
import { useIsMessageHighlight } from '../../../../views/room/MessageList/contexts/MessageHighlightContext';
import { useIsSelecting } from '../../../../views/room/MessageList/contexts/SelectedMessagesContext';
import FileAttachment from '../attachments/FileAttachment';

const highlightedRow = css`
	outline: 2px solid ${Palette.stroke['stroke-highlight']};
	background-color: ${Palette.status['status-background-warning-2']};
`;

export type FileGroupFileRowProps = {
	item: FileGroupItem;
};

const FileGroupFileRow = ({ item: { message, attachment } }: FileGroupFileRowProps) => {
	const highlighted = useIsMessageHighlight(message._id);
	const selecting = useIsSelecting();
	const { _id: mid, rid, u } = message;

	return (
		<Box
			role='listitem'
			position='relative'
			borderRadius='medium'
			className={[fileGroupItemScope, highlighted && highlightedRow]}
			data-mid={mid}
		>
			<FileAttachment {...attachment} source={{ rid, mid, username: u.username, name: u.name }} />
			{!selecting && <FileGroupItemToolbarHolder message={message} attachment={attachment} />}
		</Box>
	);
};

export default memo(FileGroupFileRow);
