import { useContext, useEffect, useEffectEvent } from 'react';

import { ImageGalleryContext } from '../../../../../contexts/ImageGalleryContext';
import { useHighlightedMessageId } from '../../../../../views/room/MessageList/contexts/MessageHighlightContext';
import { getImageId, type FileGroupItem } from '../getFileGroupItems';

// the mosaic counts the images past this one instead of showing them
const VISIBLE_IMAGES = 5;

type UseRevealHighlightedItemOptions = {
	images: FileGroupItem[];
	hiddenDocuments: FileGroupItem[];
	collapsed: boolean;
	toggleCollapsed: () => void;
	toggleFolded: () => void;
};

/** Brings into view the file a link points to when the group is hiding it: opens the group, or the gallery for an image past the last tile. */
export const useRevealHighlightedItem = ({
	images,
	hiddenDocuments,
	collapsed,
	toggleCollapsed,
	toggleFolded,
}: UseRevealHighlightedItemOptions) => {
	const highlightedId = useHighlightedMessageId();
	const { open } = useContext(ImageGalleryContext);

	const reveal = useEffectEvent((id: string) => {
		const isHighlighted = ({ message }: FileGroupItem) => message._id === id;
		const hiddenImage = images.slice(VISIBLE_IMAGES).find(isHighlighted);
		const hiddenImageId = hiddenImage && getImageId(hiddenImage);
		const inHiddenDocuments = hiddenDocuments.some(isHighlighted);

		if (hiddenImageId) {
			open(hiddenImageId);
			return;
		}
		if (inHiddenDocuments) {
			toggleFolded();
		}
		if (collapsed) {
			toggleCollapsed();
		}
	});

	const isInGroup = !!highlightedId && [...images, ...hiddenDocuments].some(({ message }) => message._id === highlightedId);

	useEffect(() => {
		if (isInGroup && highlightedId) {
			reveal(highlightedId);
		}
	}, [isInGroup, highlightedId]);
};
