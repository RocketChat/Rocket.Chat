import { Image, styled } from '../../../primitives';

export type MessageGenericPreviewImageProps = {
	url: string;
	className?: string;
	width?: number;
	height?: number;
};

const ImageFrame = styled(Image, { objectFit: 'contain' });

const MessageGenericPreviewImage = ({ url, className: _className, width, height }: MessageGenericPreviewImageProps) => (
	<ImageFrame src={url} width={width ?? '100%'} height={height ?? 200} role='img' />
);

export default MessageGenericPreviewImage;
