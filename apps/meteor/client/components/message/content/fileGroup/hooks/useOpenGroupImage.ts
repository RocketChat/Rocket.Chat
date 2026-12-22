import { useContext } from 'react';

import { ImageGalleryContext } from '../../../../../contexts/ImageGalleryContext';
import { useIsSelecting } from '../../../../../views/room/MessageList/contexts/SelectedMessagesContext';
import type { FileGroupItem } from '../getFileGroupItems';

/** Opens an image of a group in the gallery, unless the user is selecting messages. */
export const useOpenGroupImage = ({ message, attachment }: FileGroupItem) => {
	const { open } = useContext(ImageGalleryContext);
	const selecting = useIsSelecting();
	const imageId = attachment.fileId ?? message.files?.[0]?._id;

	return () => {
		if (!selecting && imageId) {
			open(imageId);
		}
	};
};
