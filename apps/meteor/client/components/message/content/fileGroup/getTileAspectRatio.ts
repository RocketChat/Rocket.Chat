import type { FileAttachmentProps } from '@rocket.chat/core-typings';
import { isFileImageAttachment } from '@rocket.chat/core-typings';

const VIDEO_ASPECT_RATIO = 16 / 9;
const MIN_TILE_ASPECT_RATIO = 1 / 2;
const MAX_TILE_ASPECT_RATIO = 5 / 2;

/** The width-to-height ratio of an image as sent, or of a square when its size wasn't stored; videos, whose size isn't stored, as 16:9. */
export const getNaturalAspectRatio = (attachment: FileAttachmentProps): number => {
	if (!isFileImageAttachment(attachment)) {
		return VIDEO_ASPECT_RATIO;
	}

	const { width, height } = attachment.image_dimensions ?? {};
	return width && height ? width / height : 1;
};

/** The ratio a tile takes among others: the natural one, held between a tall portrait and a panorama so no tile turns into a sliver. */
export const getTileAspectRatio = (attachment: FileAttachmentProps): number =>
	Math.min(Math.max(getNaturalAspectRatio(attachment), MIN_TILE_ASPECT_RATIO), MAX_TILE_ASPECT_RATIO);
