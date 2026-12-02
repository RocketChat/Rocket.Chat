import { Image } from 'react-native';

export type MessageGenericPreviewImageProps = {
	url: string;
	className?: string;
	width?: number;
	height?: number;
};

const MessageGenericPreviewImage = ({ url, className: _className, width, height }: MessageGenericPreviewImageProps) => (
	<Image source={{ uri: url }} style={{ width: width ?? '100%', height: height ?? 200 }} resizeMode='contain' accessibilityRole='image' />
);

export default MessageGenericPreviewImage;
