import { Text } from '@rocket.chat/fuselage';

import { formatBytes } from '../../../../lib/utils/formatBytes';
import FilePreviewLabel from './layout/FilePreviewLabel';

export type GenericPreviewProps = { file: File };

const GenericPreview = ({ file }: GenericPreviewProps) => (
	<FilePreviewLabel icon='file'>
		<Text fontScale='h4'>{`${file.name} - ${formatBytes(file.size, 2)}`}</Text>
	</FilePreviewLabel>
);

export default GenericPreview;
