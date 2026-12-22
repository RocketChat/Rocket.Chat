import type { IMessage } from '@rocket.chat/core-typings';
import { MessageBody } from '@rocket.chat/fuselage';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/shallow';

import { Messages } from '../../../../stores';
import FileGroupAttachments from './FileGroupAttachments';

const noFiles: IMessage[] = [];

export type FileGroupProps = {
	message: IMessage;
	/** Left out where the message is listed without its files, such as the pinned messages. */
	files?: IMessage[];
};

/** The files sent with a message, or a notice that it has some when they are not loaded. */
const FileGroup = ({ message, files }: FileGroupProps) => {
	const { t } = useTranslation();
	const loadedFiles = Messages.useStore(
		useShallow((state) =>
			files
				? noFiles
				: state
						.filter((record) => record.mediaGroupId === message._id && record.u._id === message.u._id && record._hidden !== true)
						.sort((a, b) => a.ts.getTime() - b.ts.getTime()),
		),
	);
	const shownFiles = files ?? loadedFiles;

	if (shownFiles.length) {
		return <FileGroupAttachments message={message} files={shownFiles} />;
	}

	return !files ? <MessageBody>{t('Message_with_attachment')}</MessageBody> : null;
};

export default memo(FileGroup);
