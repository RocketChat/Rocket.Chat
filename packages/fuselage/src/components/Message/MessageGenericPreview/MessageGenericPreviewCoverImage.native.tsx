import { Image } from 'react-native';

export type MessageGenericPreviewCoverImageProps = {
	url: string;
	width: number;
	height: number;
	className?: string;
};

const MessageGenericPreviewCoverImage = ({ url, width, height, className: _className }: MessageGenericPreviewCoverImageProps) => (
	<Image
		source={{ uri: url }}
		style={{ width: '100%', aspectRatio: width / height }}
		resizeMode='cover'
		accessibilityRole='image'
		testID='preview-image'
	/>
);

export default MessageGenericPreviewCoverImage;
