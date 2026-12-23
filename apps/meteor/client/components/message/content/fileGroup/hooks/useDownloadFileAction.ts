import type { FileAttachmentProps } from '@rocket.chat/core-typings';
import { useMemo } from 'react';

import type { MessageActionConfig } from '../../../../../lib/MessageAction';
import { useDownloadAttachments } from './useDownloadAttachments';

/** The menu item that downloads one file of a group, if its sender allows it. */
export const useDownloadFileAction = (attachment: FileAttachmentProps): MessageActionConfig[] => {
	const downloadAttachments = useDownloadAttachments();

	return useMemo<MessageActionConfig[]>(
		() =>
			attachment.title_link_download
				? [
						{
							id: 'download-file',
							icon: 'cloud-arrow-down',
							label: 'Download',
							type: 'duplication',
							order: 0,
							group: 'menu',
							action: () => downloadAttachments([attachment]),
						},
					]
				: [],
		[attachment, downloadAttachments],
	);
};
