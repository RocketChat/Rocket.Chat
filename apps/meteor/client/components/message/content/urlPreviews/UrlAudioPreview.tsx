import { AudioPlayer } from '@rocket.chat/fuselage';

import { useAudioPlayerLabels } from '../../../../hooks/useAudioPlayerLabels';
import type { UrlPreviewMetadata } from './UrlPreviewMetadata';

export type UrlAudioPreviewProps = Pick<UrlPreviewMetadata, 'url'>;

const UrlAudioPreview = ({ url }: UrlAudioPreviewProps) => {
	const labels = useAudioPlayerLabels();

	return <AudioPlayer src={url} {...labels} />;
};

export default UrlAudioPreview;
