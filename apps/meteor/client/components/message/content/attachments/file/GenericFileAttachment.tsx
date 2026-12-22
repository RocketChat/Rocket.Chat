import type { MessageAttachmentBase } from '@rocket.chat/core-typings';
import {
	MessageBlock,
	MessageGenericPreview,
	MessageGenericPreviewContent,
	MessageGenericPreviewIcon,
	MessageGenericPreviewTitle,
	MessageGenericPreviewDescription,
} from '@rocket.chat/fuselage';

import { getFileExtension } from '../../../../../../lib/utils/getFileExtension';
import MarkdownText from '../../../../MarkdownText';
import MessageCollapsible from '../../../MessageCollapsible';
import MessageContentBody from '../../../MessageContentBody';
import AttachmentSize from '../structure/AttachmentSize';
import { useFileTitleProps } from './hooks/useFileTitleProps';

export type GenericFileAttachmentProps = MessageAttachmentBase;

const GenericFileAttachment = ({
	title,
	description,
	descriptionMd,
	title_link: link,
	title_link_download: hasDownload,
	size,
	format,
	collapsed,
}: GenericFileAttachmentProps) => {
	const titleProps = useFileTitleProps({ title, link, hasDownload, size, format });

	return (
		<>
			{descriptionMd ? <MessageContentBody md={descriptionMd} /> : <MarkdownText parseEmoji content={description} />}
			<MessageCollapsible title={title} hasDownload={hasDownload} link={link} isCollapsed={collapsed}>
				<MessageBlock fixedWidth>
					<MessageGenericPreview>
						<MessageGenericPreviewContent
							thumb={<MessageGenericPreviewIcon name='attachment-file' type={format || getFileExtension(title)} />}
						>
							<MessageGenericPreviewTitle {...titleProps}>{title}</MessageGenericPreviewTitle>
							{size && (
								<MessageGenericPreviewDescription>
									<AttachmentSize size={size} wrapper={false} />
								</MessageGenericPreviewDescription>
							)}
						</MessageGenericPreviewContent>
					</MessageGenericPreview>
				</MessageBlock>
			</MessageCollapsible>
		</>
	);
};

export default GenericFileAttachment;
