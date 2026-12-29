import { Button, Icon, MessageBody, Stack } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import { useMatrixMedia } from '../hooks/useMatrixMedia';

const mediaIcons = { 'm.image': 'image', 'm.audio': 'audio', 'm.video': 'video', 'm.file': 'file-generic' } as const;

export type MatrixMediaAttachmentProps = {
	id: string;
	rid: string;
	raw: unknown;
	msg: string;
};

const MatrixMediaAttachment = ({ id, rid, raw, msg }: MatrixMediaAttachmentProps) => {
	const { t } = useTranslation();
	const { media, loading, failed, url, preview, open, onPreviewError, retried } = useMatrixMedia(rid, raw);
	const actionLabel = failed ? t('Retry') : t('Open');
	const captionId = msg && msg !== media?.filename ? `${id}-caption` : undefined;
	const errorId = failed ? `${id}-error` : undefined;

	return (
		<MessageBody id={id} role='document' aria-roledescription={t('message_body')} dir='auto'>
			{!media ? (
				t('Federation_Matrix_Media_unsupported')
			) : (
				<Stack data-testid='matrix-media' align='start' gap='x8'>
					{captionId && <span id={captionId}>{msg}</span>}
					<Stack direction='row' align='center' gap='x8' wrap>
						<Icon name={media.info.mimetype === 'application/pdf' ? 'file-pdf' : mediaIcons[media.msgtype]} size='x20' />
						<strong>
							<bdi>{media.filename}</bdi>
						</strong>
						{url ? (
							<a data-testid='matrix-media-download' href={url} download={media.filename}>
								{t('Download_file')}
							</a>
						) : (
							<Button type='button' size='small' disabled={loading} aria-describedby={errorId} onClick={open}>
								{loading ? t('Loading') : actionLabel}
							</Button>
						)}
					</Stack>
					{failed && (
						<span role='alert' id={errorId}>
							{retried ? t('Federation_Matrix_Media_retry_failed') : t('Federation_Matrix_Media_open_failed')}
						</span>
					)}
					{preview === 'm.image' && (
						<img src={url} alt={media.filename} onError={onPreviewError} style={{ maxWidth: '100%', maxHeight: 368 }} />
					)}
					{preview === 'm.audio' && (
						// oxlint-disable-next-line jsx-a11y/media-has-caption -- Matrix voice clips have only an optional text description, not timed captions.
						<audio controls src={url} onError={onPreviewError} aria-label={media.filename} aria-describedby={captionId} />
					)}
					{preview === 'm.video' && (
						// oxlint-disable-next-line jsx-a11y/media-has-caption -- Matrix attachments have no timed caption track.
						<video
							controls
							playsInline
							src={url}
							onError={onPreviewError}
							aria-label={media.filename}
							aria-describedby={captionId}
							style={{ maxWidth: '100%', maxHeight: 368 }}
						/>
					)}
				</Stack>
			)}
		</MessageBody>
	);
};

export default MatrixMediaAttachment;
