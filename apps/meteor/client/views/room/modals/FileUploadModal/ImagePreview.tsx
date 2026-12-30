import { useState } from 'react';

import GenericPreview from './GenericPreview';
import FilePreviewImage from './layout/FilePreviewImage';
import PreviewSkeleton from './PreviewSkeleton';

export type ImagePreviewProps = {
	url: string;
	file: File;
	altText?: string;
};

const ImagePreview = ({ url, file, altText = '' }: ImagePreviewProps) => {
	const [error, setError] = useState(false);
	const [loading, setLoading] = useState(true);

	const handleLoad = (): void => setLoading(false);
	const handleError = (): void => {
		setLoading(false);
		setError(true);
	};

	if (error) {
		return <GenericPreview file={file} />;
	}

	return (
		<>
			{loading && <PreviewSkeleton />}
			<FilePreviewImage src={url} alt={altText} hidden={loading} onLoad={handleLoad} onError={handleError} />
		</>
	);
};

export default ImagePreview;
