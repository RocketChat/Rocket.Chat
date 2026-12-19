import { createContext } from 'react';

type ImageGalleryContextValue = {
	imageId: string;
	isOpen: boolean;
	onClose: () => void;
	open: (imageId: string) => void;
};

export const ImageGalleryContext = createContext<ImageGalleryContextValue>({
	imageId: '',
	isOpen: false,
	onClose: () => undefined,
	open: () => undefined,
});
