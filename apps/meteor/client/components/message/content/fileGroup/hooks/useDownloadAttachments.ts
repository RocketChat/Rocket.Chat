import type { FileAttachmentProps } from '@rocket.chat/core-typings';
import { Random } from '@rocket.chat/random';
import { useMediaUrl } from '@rocket.chat/ui-contexts';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { forAttachmentDownload, registerDownloadForUid } from '../../../../../hooks/useDownloadFromServiceWorker';
import { download } from '../../../../../lib/download';

export const useDownloadAttachments = () => {
	const getURL = useMediaUrl();
	const { t } = useTranslation();

	return useCallback(
		(attachments: FileAttachmentProps[]) => {
			attachments.forEach(({ title_link: link, title_link_download: hasDownload, title }) => {
				if (!link || !hasDownload) {
					return;
				}

				if (link.includes('/file-decrypt/')) {
					const uid = Random.id();
					registerDownloadForUid(uid, t, title);
					forAttachmentDownload(uid, link);
					return;
				}

				download(`${getURL(link)}?download`, title ?? '');
			});
		},
		[getURL, t],
	);
};
