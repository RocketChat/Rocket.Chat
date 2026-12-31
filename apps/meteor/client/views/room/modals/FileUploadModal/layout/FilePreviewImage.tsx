import { Box } from '@rocket.chat/fuselage';

export type FilePreviewImageProps = {
	src: string;
	alt: string;
	/** Keeps the image out of the layout until it has loaded. */
	hidden?: boolean;
	onLoad: () => void;
	onError: () => void;
};

/**
 * An image preview, scaled down to fit the preview area without cropping.
 */
const FilePreviewImage = ({ src, alt, hidden, onLoad, onError }: FilePreviewImageProps) => (
	<Box
		is='img'
		src={src}
		alt={alt}
		maxWidth='full'
		objectFit='contain'
		onLoad={onLoad}
		onError={onError}
		display={hidden ? 'none' : 'initial'}
	/>
);

export default FilePreviewImage;
