import { Box } from '@rocket.chat/fuselage';
import { useAttachmentDimensions } from '@rocket.chat/ui-contexts';
import { memo, useState, useMemo } from 'react';

import { isLocalFileUrl } from '../../../../../lib/utils/isLocalFileUrl';
import ImageBox from './image/ImageBox';
import Load from './image/Load';
import Retry from './image/Retry';

export type AttachmentImageProps = {
	previewUrl?: string;
	dataSrc?: string;
	src: string;
	loadImage?: boolean;
	setLoadImage: () => void;
	id: string | undefined;
	width: number;
	height: number;
	alt?: string;
} & ({ loadImage: true } | { loadImage: false; setLoadImage: () => void });

const getDimensions = (
	originalWidth: number,
	originalHeight: number,
	limits: { width: number; height: number },
): { width: number; height: number; ratio: number } => {
	const widthRatio = originalWidth / limits.width;
	const heightRatio = originalHeight / limits.height;

	if (widthRatio > heightRatio) {
		const width = Math.min(originalWidth, limits.width);
		const height = (width / originalWidth) * originalHeight;
		return { width, height, ratio: (height / width) * 100 };
	}

	const height = Math.min(originalHeight, limits.height);
	const width = (height / originalHeight) * originalWidth;
	return { width, height, ratio: (height / width) * 100 };
};

const AttachmentImage = ({ id, previewUrl, dataSrc, loadImage = true, setLoadImage, src, alt = '', ...size }: AttachmentImageProps) => {
	const limits = useAttachmentDimensions();

	const [error, setError] = useState(false);

	const { width = limits.width, height = limits.height } = size;

	const { setHasNoError } = useMemo(
		() => ({
			setHasNoError: (): void => setError(false),
		}),
		[],
	);

	const dimensions = getDimensions(width, height, limits);

	// The room gallery only has the files of the server.
	const local = isLocalFileUrl(src);

	const background = previewUrl && `url(${previewUrl}) center center / cover no-repeat fixed`;

	if (!loadImage) {
		return <Load width={dimensions.width || limits.width} height={dimensions.height || limits.height} load={setLoadImage} />;
	}

	if (error) {
		return <Retry retry={setHasNoError} />;
	}

	return (
		<Box width={dimensions.width} maxWidth='full' position='relative'>
			<Box paddingBlockStart={`${dimensions.ratio}%`} position='relative'>
				<ImageBox
					is='picture'
					position='absolute'
					onError={() => setError(true)}
					style={{
						...(previewUrl && { background, boxSizing: 'content-box' }),
						top: 0,
						left: 0,
						bottom: 0,
						right: 0,
					}}
				>
					<img
						data-id={local ? src : id}
						className={local ? 'preview-image' : 'gallery-item'}
						data-src={dataSrc || src}
						src={src}
						alt={alt}
						width={dimensions.width}
						height={dimensions.height}
						loading='lazy'
					/>
				</ImageBox>
			</Box>
		</Box>
	);
};

export default memo(AttachmentImage);
