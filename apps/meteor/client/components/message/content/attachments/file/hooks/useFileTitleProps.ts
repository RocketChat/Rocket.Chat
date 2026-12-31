import type { MessageGenericPreviewTitleProps } from '@rocket.chat/fuselage';
import { useMediaUrl, useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import type { UIEvent } from 'react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { forAttachmentDownload, registerDownloadForUid } from '../../../../../../hooks/useDownloadFromServiceWorker';
import { useOpenEncryptedPdf } from './useOpenEncryptedPdf';

const openDocumentViewer = window.RocketChatDesktop?.openDocumentViewer;
const supportedDocumentViewerFormats = window.RocketChatDesktop?.supportedDocumentViewerFormats;

// `format` comes from getFileExtension, which upper-cases the extension.
const MARKDOWN_FILE_FORMATS = ['MD', 'MARKDOWN'];

type FileTitle = {
	title?: string;
	link?: string;
	hasDownload?: boolean;
	size?: number;
	format?: string;
};

/** Makes the title of a file open it: in the desktop document viewer when it can show the file, in the browser otherwise. */
export const useFileTitleProps = ({
	title,
	link,
	hasDownload,
	size,
	format,
}: FileTitle): Pick<MessageGenericPreviewTitleProps, 'download' | 'externalUrl' | 'onClick'> => {
	const getURL = useMediaUrl();
	const uid = useId();
	const { t } = useTranslation();
	const openEncryptedPdf = useOpenEncryptedPdf();
	const dispatchToastMessage = useToastMessageDispatch();

	const handleTitleClick = async (event: UIEvent): Promise<void> => {
		if (!link) {
			return;
		}

		const isEncrypted = link.includes('/file-decrypt/');
		const isMarkdown = MARKDOWN_FILE_FORMATS.includes(format ?? '');

		try {
			if (format === 'PDF' && openDocumentViewer) {
				event.preventDefault();

				if (isEncrypted) {
					await openEncryptedPdf(link, title, size, format, openDocumentViewer);
					return;
				}

				const url = new URL(getURL(link), window.location.origin);
				url.searchParams.set('contentDisposition', 'inline');
				openDocumentViewer(url.toString(), format, '');
				return;
			}

			if (isMarkdown && !isEncrypted && openDocumentViewer && supportedDocumentViewerFormats?.().includes('markdown')) {
				event.preventDefault();

				const url = new URL(getURL(link), window.location.origin);
				url.searchParams.set('contentDisposition', 'inline');
				openDocumentViewer(url.toString(), 'markdown', '');
				return;
			}

			if (isEncrypted) {
				event.preventDefault();
				registerDownloadForUid(uid, t, title);
				forAttachmentDownload(uid, link);
			}
		} catch (error) {
			dispatchToastMessage({ type: 'error', message: t('FileUpload_Error_Trying_To_Open_File') });
		}
	};

	const getExternalUrl = () => {
		if (!hasDownload || !link) return undefined;

		if (openDocumentViewer) {
			const url = new URL(getURL(link), window.location.origin);
			url.searchParams.set('download', '');
			return url.toString();
		}

		return getURL(link);
	};

	return { download: !!openDocumentViewer, externalUrl: getExternalUrl(), onClick: (event) => void handleTitleClick(event) };
};
