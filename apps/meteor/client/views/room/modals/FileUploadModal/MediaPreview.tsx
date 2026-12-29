import { AudioPlayer } from '@rocket.chat/fuselage';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { useAudioPlayerLabels } from '../../../../hooks/useAudioPlayerLabels';
import { userAgentMIMETypeFallback } from '../../../../lib/utils/userAgentMIMETypeFallback';
import { useFileAsDataURL } from '../../hooks/useFileAsDataURL';
import { FilePreviewType } from './FilePreview';
import ImagePreview from './ImagePreview';
import FilePreviewLabel from './layout/FilePreviewLabel';
import FilePreviewVideo from './layout/FilePreviewVideo';
import PreviewSkeleton from './PreviewSkeleton';

export type MediaPreviewProps = {
	file: File;
	url?: string;
	fileType: FilePreviewType;
	altText?: string;
};

const MediaPreview = ({ file, url: remoteUrl, fileType, altText }: MediaPreviewProps) => {
	const [dataURLLoaded, dataURL] = useFileAsDataURL(file);
	const loaded = remoteUrl ? true : dataURLLoaded;
	const url = remoteUrl ?? dataURL;
	const { t } = useTranslation();
	const audioPlayerLabels = useAudioPlayerLabels();

	if (!loaded) {
		return <PreviewSkeleton />;
	}

	if (typeof url !== 'string') {
		return <FilePreviewLabel icon='image'>{t('FileUpload_Cannot_preview_file')}</FilePreviewLabel>;
	}

	if (fileType === FilePreviewType.IMAGE) {
		return <ImagePreview url={url} file={file} altText={altText} />;
	}

	if (fileType === FilePreviewType.VIDEO) {
		return (
			<FilePreviewVideo>
				<source src={url} type={userAgentMIMETypeFallback(file.type)} />
				{t('Browser_does_not_support_video_element')}
			</FilePreviewVideo>
		);
	}

	if (fileType === FilePreviewType.AUDIO) {
		return <AudioPlayer src={url} {...audioPlayerLabels} />;
	}

	throw new Error('Wrong props provided for MediaPreview');
};

export default memo(MediaPreview);
