import { useContext } from 'react';

import { ImageGalleryContext } from '../../../../../contexts/ImageGalleryContext';
import { useIsSelecting } from '../../../../../views/room/MessageList/contexts/SelectedMessagesContext';
import { getImageId, type FileGroupItem } from '../getFileGroupItems';

/** Opens an image of a group in the gallery, unless the user is selecting messages. */
export const useOpenGroupImage = (item: FileGroupItem) => {
	const { open } = useContext(ImageGalleryContext);
	const selecting = useIsSelecting();
	const imageId = getImageId(item);

	return () => {
		if (!selecting && imageId) {
			open(imageId);
		}
	};
};
