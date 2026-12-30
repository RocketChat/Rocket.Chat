import type { MessageAttachmentBase } from '@rocket.chat/core-typings';
import { isFileAttachment, isQuoteAttachment } from '@rocket.chat/core-typings';
import { MessageBody } from '@rocket.chat/fuselage';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { isDeferredFileAttachment } from '../../../../lib/deferredFile';
import DefaultAttachment from './DefaultAttachment';
import DeferredAttachment from './DeferredAttachment';
import type { AudioAttachmentSource } from './file/AudioAttachment';
import FileAttachment from './FileAttachment';
import { QuoteAttachment } from './QuoteAttachment';

export type AttachmentsItemProps = {
	attachment: MessageAttachmentBase;
	id: string | undefined;
	path: string;
	source?: AudioAttachmentSource;
};

const AttachmentsItem = ({ attachment, id, path, source }: AttachmentsItemProps) => {
	const { t } = useTranslation();

	if (isDeferredFileAttachment(attachment)) {
		const { deferred } = attachment;
		if ('unavailable' in deferred) return <MessageBody>{t(deferred.unavailable)}</MessageBody>;
		return <DeferredAttachment attachment={attachment} file={deferred} source={source} />;
	}

	if (isFileAttachment(attachment)) {
		return <FileAttachment id={id} source={source} {...attachment} />;
	}

	if (isQuoteAttachment(attachment)) {
		return <QuoteAttachment attachment={attachment} source={source} path={path} />;
	}

	return <DefaultAttachment {...attachment} collapseKey={source?.mid ? `${source.mid}-${path}` : undefined} />;
};

export default memo(AttachmentsItem);
