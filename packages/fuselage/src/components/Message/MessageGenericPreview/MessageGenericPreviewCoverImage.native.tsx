import { Image, styled } from '../../../primitives';

export type MessageGenericPreviewCoverImageProps = {
	url: string;
	width: number;
	height: number;
	className?: string;
};

const ImageFrame = styled(Image, { width: '100%', objectFit: 'cover' });

const MessageGenericPreviewCoverImage = ({ url, width, height, className: _className }: MessageGenericPreviewCoverImageProps) => (
	<ImageFrame src={url} aspectRatio={width / height} role='img' testID='preview-image' />
);

export default MessageGenericPreviewCoverImage;
