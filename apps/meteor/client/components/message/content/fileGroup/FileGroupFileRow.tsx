import { memo } from 'react';

import { useIsMessageHighlight } from '../../../../views/room/MessageList/contexts/MessageHighlightContext';
import { useIsSelecting } from '../../../../views/room/MessageList/contexts/SelectedMessagesContext';
import FileAttachment from '../attachments/FileAttachment';
import FileGroupItemStatus from './FileGroupItemStatus';
import FileGroupItemToolbarHolder from './FileGroupItemToolbarHolder';
import { fileGroupItemHighlighted, fileGroupItemScope } from './FileGroupItemToolbarReveal';
import type { FileGroupItem } from './getFileGroupItems';

export type FileGroupFileRowProps = {
	item: FileGroupItem;
};

/** An audio or video file of a group, with its own player. */
const FileGroupFileRow = ({ item: { message, attachment } }: FileGroupFileRowProps) => {
	const highlighted = useIsMessageHighlight(message._id);
	const selecting = useIsSelecting();
	const { _id: mid, rid, u } = message;

	return (
		<div className={[fileGroupItemScope, highlighted && fileGroupItemHighlighted].filter(Boolean).join(' ')} data-mid={mid}>
			<FileAttachment {...attachment} source={{ rid, mid, username: u.username, name: u.name }} />
			<FileGroupItemStatus message={message} />
			{!selecting && <FileGroupItemToolbarHolder message={message} attachment={attachment} />}
		</div>
	);
};

export default memo(FileGroupFileRow);
