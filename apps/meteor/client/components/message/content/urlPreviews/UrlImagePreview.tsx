import { Box, MessageGenericPreviewImage } from '@rocket.chat/fuselage';

import { useOembedLayout } from '../../hooks/useOembedLayout';
import type { UrlPreviewMetadata } from './UrlPreviewMetadata';

const UrlImagePreview = ({ url }: Pick<UrlPreviewMetadata, 'url'>) => {
	const { maxHeight: oembedMaxHeight } = useOembedLayout();

	return (
		<Box maxHeight={oembedMaxHeight} maxWidth='100%' overflow='hidden'>
			<MessageGenericPreviewImage
				data-id={url}
				className='preview-image'
				url={url || ''}
				alt=''
				style={{ maxHeight: oembedMaxHeight, width: 'auto', maxWidth: '100%', objectFit: 'contain' }}
			/>
		</Box>
	);
};

export default UrlImagePreview;
