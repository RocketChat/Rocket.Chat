import type { MessageAttachmentBase } from '@rocket.chat/core-typings';
import { isFileAttachment, isQuoteAttachment } from '@rocket.chat/core-typings';
import { memo } from 'react';

import DefaultAttachment from './DefaultAttachment';
import type { AudioAttachmentSource } from './file/AudioAttachment';
import FileAttachment from './FileAttachment';
import { QuoteAttachment } from './QuoteAttachment';

export type AttachmentsItemProps = {
	attachment: MessageAttachmentBase;
	id: string | undefined;
	path: string;
	source?: AudioAttachmentSource;
	/** The position of the attachment in the stored message, when it is a top-level one. */
	messageIndex?: number;
};

const AttachmentsItem = ({ attachment, id, path, source, messageIndex }: AttachmentsItemProps) => {
	if (isFileAttachment(attachment)) {
		return <FileAttachment id={id} source={source} {...attachment} />;
	}

	if (isQuoteAttachment(attachment)) {
		return <QuoteAttachment attachment={attachment} source={source} path={path} />;
	}

	return (
		<DefaultAttachment
			{...attachment}
			collapseKey={source?.mid ? `${source.mid}-${path}` : undefined}
			location={
				source?.rid && source.mid && messageIndex !== undefined
					? { rid: source.rid, mid: source.mid, attachmentIndex: messageIndex }
					: undefined
			}
		/>
	);
};

export default memo(AttachmentsItem);
