import { isFileImageAttachment } from '@rocket.chat/core-typings';
import { MessageMediaTile } from '@rocket.chat/fuselage';
import { useMediaUrl } from '@rocket.chat/ui-contexts';
import { memo, useState } from 'react';

import { useIsMessageHighlight } from '../../../../views/room/MessageList/contexts/MessageHighlightContext';
import { useIsSelecting } from '../../../../views/room/MessageList/contexts/SelectedMessagesContext';
import FileGroupItemToolbarLoader from './FileGroupItemToolbarLoader';
import { fileGroupItemHighlighted } from './FileGroupItemToolbarReveal';
import type { FileGroupItem } from './getFileGroupItems';
import { useOpenGroupImage } from './hooks/useOpenGroupImage';

export type FileGroupMediaTileProps = {
	item: FileGroupItem;
};

const FileGroupMediaTile = ({ item }: FileGroupMediaTileProps) => {
	const { message, attachment } = item;
	const getURL = useMediaUrl();
	const openImage = useOpenGroupImage(item);
	const highlighted = useIsMessageHighlight(message._id);
	const selecting = useIsSelecting();
	// the toolbar loads the room on the first hover or focus, not for every tile on screen
	const [toolbarEnabled, setToolbarEnabled] = useState(false);
	const enableToolbar = () => setToolbarEnabled(true);

	if (!isFileImageAttachment(attachment)) {
		return null;
	}

	return (
		<MessageMediaTile
			src={getURL(attachment.image_url)}
			alt={attachment.image_alt || attachment.description || attachment.title || ''}
			className={highlighted ? fileGroupItemHighlighted : undefined}
			data-mid={message._id}
			onPress={openImage}
			onPointerEnter={enableToolbar}
			onFocus={enableToolbar}
			toolbar={!selecting && <FileGroupItemToolbarLoader compact message={message} attachment={attachment} enabled={toolbarEnabled} />}
		/>
	);
};

export default memo(FileGroupMediaTile);
