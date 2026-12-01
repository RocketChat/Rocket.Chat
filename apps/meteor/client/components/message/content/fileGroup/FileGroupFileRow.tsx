import { memo } from 'react';

import FileGroupItemFrame from './FileGroupItemFrame';
import FileGroupItemToolbarHolder from './FileGroupItemToolbarHolder';
import type { FileGroupItem } from './getFileGroupItems';
import { useIsMessageHighlight } from '../../../../views/room/MessageList/contexts/MessageHighlightContext';
import { useIsSelecting } from '../../../../views/room/MessageList/contexts/SelectedMessagesContext';
import FileAttachment from '../attachments/FileAttachment';

export type FileGroupFileRowProps = {
	item: FileGroupItem;
};

const FileGroupFileRow = ({ item: { message, attachment } }: FileGroupFileRowProps) => {
	const highlighted = useIsMessageHighlight(message._id);
	const selecting = useIsSelecting();
	const { _id: mid, rid, u } = message;

	return (
		<FileGroupItemFrame variant='row' highlighted={highlighted} data-mid={mid}>
			<FileAttachment {...attachment} source={{ rid, mid, username: u.username, name: u.name }} />
			{!selecting && <FileGroupItemToolbarHolder message={message} attachment={attachment} />}
		</FileGroupItemFrame>
	);
};

export default memo(FileGroupFileRow);
