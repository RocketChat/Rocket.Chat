import {
	Button,
	MessageBlock,
	MessageGenericPreview,
	MessageGenericPreviewContent,
	MessageGenericPreviewDescription,
	MessageGenericPreviewIcon,
	MessageGenericPreviewTitle,
	Stack,
} from '@rocket.chat/fuselage';
import { AttachmentContext } from '@rocket.chat/ui-contexts';
import { useContext, useId, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { getFileExtension } from '../../../../../lib/utils/getFileExtension';
import { toOpenedAttachment, type DeferredFile, type DeferredFileAttachment } from '../../../../lib/deferredFile';
import MessageContentBody from '../../MessageContentBody';
import type { AudioAttachmentSource } from './file/AudioAttachment';
import { useDeferredFile } from './file/hooks/useDeferredFile';
import FileAttachment from './FileAttachment';
import AttachmentSize from './structure/AttachmentSize';

export type DeferredAttachmentProps = {
	attachment: DeferredFileAttachment;
	file: DeferredFile;
	source?: AudioAttachmentSource;
};

/** Offers to open a file that has no URL yet, then shows it as any other attachment. */
const DeferredAttachment = ({ attachment, file, source }: DeferredAttachmentProps) => {
	const { t } = useTranslation();
	const errorId = useId();
	const context = useContext(AttachmentContext);
	const autoOpen = file.kind === 'image' && context.autoLoadEmbedMedias && !context.collapsedByDefault;
	const { opened, loading, failed, retried, open } = useDeferredFile(file, autoOpen);
	// The person already asked for this file, so the preferences that hold media back no longer apply.
	const openedContext = useMemo(() => ({ ...context, collapsedByDefault: false, autoLoadEmbedMedias: true }), [context]);

	if (opened) {
		return (
			<AttachmentContext.Provider value={openedContext}>
				<FileAttachment key={opened.url} source={source} {...toOpenedAttachment(attachment, opened)} />
			</AttachmentContext.Provider>
		);
	}

	const { title, size, descriptionMd } = attachment;
	const action = failed ? t('Retry') : t('Open');

	return (
		<>
			{descriptionMd && <MessageContentBody md={descriptionMd} />}
			<Stack align='start' gap='x8'>
				<MessageBlock fixedWidth>
					<MessageGenericPreview>
						<MessageGenericPreviewContent thumb={<MessageGenericPreviewIcon name='attachment-file' type={getFileExtension(title)} />}>
							<MessageGenericPreviewTitle>{title}</MessageGenericPreviewTitle>
							{size && (
								<MessageGenericPreviewDescription>
									<AttachmentSize size={size} wrapper={false} />
								</MessageGenericPreviewDescription>
							)}
						</MessageGenericPreviewContent>
					</MessageGenericPreview>
				</MessageBlock>
				{failed && (
					<span role='alert' id={errorId}>
						{retried ? t('Federation_Matrix_Media_retry_failed') : t('Federation_Matrix_Media_open_failed')}
					</span>
				)}
				<Button size='small' disabled={loading} aria-describedby={failed ? errorId : undefined} onPress={open}>
					{loading ? t('Loading') : action}
				</Button>
			</Stack>
		</>
	);
};

export default DeferredAttachment;
