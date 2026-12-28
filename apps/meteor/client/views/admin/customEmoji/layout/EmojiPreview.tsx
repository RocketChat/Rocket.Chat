import { Box } from '@rocket.chat/fuselage';

export type EmojiPreviewProps = {
	src: string;
	alt: string;
};

/**
 * The emoji image about to be uploaded, centred under its field.
 */
const EmojiPreview = ({ src, alt }: EmojiPreviewProps) => (
	<Box display='flex' justifyContent='center'>
		<Box is='img' objectFit='contain' width='x120' height='x120' src={src} alt={alt} />
	</Box>
);

export default EmojiPreview;
