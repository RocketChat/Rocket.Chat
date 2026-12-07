import { Box } from '@rocket.chat/fuselage';

type FeaturePreviewImageProps = {
	src: string;
};

/**
 * The screenshot under a feature preview's toggle; it repeats the description, so assistive technology skips it.
 */
const FeaturePreviewImage = ({ src }: FeaturePreviewImageProps) => (
	<Box is='img' width='100%' height='auto' marginBlockStart='x16' src={src} alt='' />
);

export default FeaturePreviewImage;
