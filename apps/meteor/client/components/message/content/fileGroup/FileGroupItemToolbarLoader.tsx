import type { FileAttachmentProps, IMessage } from '@rocket.chat/core-typings';
import { useQuery } from '@tanstack/react-query';
import { Suspense, lazy } from 'react';

import { useChat } from '../../../../views/room/contexts/ChatContext';

const FileGroupItemToolbar = lazy(() => import('./FileGroupItemToolbar'));

type FileGroupItemToolbarLoaderProps = {
	message: IMessage;
	attachment: FileAttachmentProps;
	enabled: boolean;
	onChangeMenuVisibility?: (visible: boolean) => void;
};

/** The actions of one file of a group, loaded only once they may be shown. */
const FileGroupItemToolbarLoader = ({
	message,
	attachment,
	enabled,
	onChangeMenuVisibility = () => undefined,
}: FileGroupItemToolbarLoaderProps) => {
	const chat = useChat();

	const { data, isSuccess } = useQuery({
		queryKey: ['toolbox', message._id, 'message'],
		queryFn: async () => ({
			room: await chat?.data.findRoom(),
			subscription: await chat?.data.findSubscription(),
		}),
		enabled,
	});

	if (!enabled || !isSuccess || !data.room) {
		return null;
	}

	return (
		<Suspense fallback={null}>
			<FileGroupItemToolbar
				message={message}
				attachment={attachment}
				room={data.room}
				subscription={data.subscription}
				onChangeMenuVisibility={onChangeMenuVisibility}
			/>
		</Suspense>
	);
};

export default FileGroupItemToolbarLoader;
