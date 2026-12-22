import { isFileImageAttachment } from '@rocket.chat/core-typings';
import { MessageMediaTile } from '@rocket.chat/fuselage';
import { useMediaUrl } from '@rocket.chat/ui-contexts';
import { memo, useContext, useState } from 'react';

import { ImageGalleryContext } from '../../../../contexts/ImageGalleryContext';
import { useIsMessageHighlight } from '../../../../views/room/MessageList/contexts/MessageHighlightContext';
import { useIsSelecting } from '../../../../views/room/MessageList/contexts/SelectedMessagesContext';
import FileGroupItemToolbarLoader from './FileGroupItemToolbarLoader';
import { fileGroupItemHighlighted } from './FileGroupItemToolbarReveal';
import type { FileGroupItem } from './getFileGroupItems';

export type FileGroupMediaTileProps = {
	item: FileGroupItem;
};

const FileGroupMediaTile = ({ item: { message, attachment } }: FileGroupMediaTileProps) => {
	const getURL = useMediaUrl();
	const { open } = useContext(ImageGalleryContext);
	const highlighted = useIsMessageHighlight(message._id);
	const selecting = useIsSelecting();
	// the toolbar loads the room on the first hover or focus, not for every tile on screen
	const [toolbarEnabled, setToolbarEnabled] = useState(false);
	const enableToolbar = () => setToolbarEnabled(true);

	const imageId = attachment.fileId ?? message.files?.[0]?._id;

	if (!isFileImageAttachment(attachment)) {
		return null;
	}

	return (
		<MessageMediaTile
			src={getURL(attachment.image_url)}
			alt={attachment.image_alt || attachment.title || ''}
			className={highlighted ? fileGroupItemHighlighted : undefined}
			data-mid={message._id}
			onPress={() => imageId && open(imageId)}
			onPointerEnter={enableToolbar}
			onFocus={enableToolbar}
			toolbar={!selecting && <FileGroupItemToolbarLoader message={message} attachment={attachment} enabled={toolbarEnabled} />}
		/>
	);
};

export default memo(FileGroupMediaTile);
