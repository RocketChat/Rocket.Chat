import type { FileAttachmentProps } from '@rocket.chat/core-typings';
import { Random } from '@rocket.chat/random';
import { useMediaUrl, useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { forAttachmentDownload, registerDownloadForUid } from '../../../../../hooks/useDownloadFromServiceWorker';
import { download } from '../../../../../lib/download';

const isEncrypted = ({ title_link: link }: FileAttachmentProps) => !!link?.includes('/file-decrypt/');

/** Downloads every file that allows it, and tells the user when encrypted ones can't be decrypted in this page. */
export const useDownloadAttachments = () => {
	const getURL = useMediaUrl();
	const { t } = useTranslation();
	const dispatchToastMessage = useToastMessageDispatch();

	return useCallback(
		(attachments: FileAttachmentProps[]) => {
			const downloadable = attachments.filter(({ title_link: link, title_link_download: hasDownload }) => link && hasDownload);
			const canDecrypt = !!navigator.serviceWorker?.controller;

			if (!canDecrypt && downloadable.some(isEncrypted)) {
				dispatchToastMessage({ type: 'error', message: t('Download_Disabled') });
			}

			downloadable.forEach((attachment) => {
				const { title_link: link = '', title } = attachment;

				if (isEncrypted(attachment)) {
					if (!canDecrypt) {
						return;
					}
					const uid = Random.id();
					registerDownloadForUid(uid, t, title);
					forAttachmentDownload(uid, link);
					return;
				}

				download(`${getURL(link)}?download`, title ?? '');
			});
		},
		[dispatchToastMessage, getURL, t],
	);
};
