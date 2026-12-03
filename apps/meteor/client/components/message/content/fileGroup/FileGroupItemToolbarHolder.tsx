import type { FileAttachmentProps, IMessage } from '@rocket.chat/core-typings';
import { useIsVisible } from '@rocket.chat/ui-client';
import { useQuery } from '@tanstack/react-query';
import { Suspense, lazy, memo, useState } from 'react';

import FileGroupItemToolbarReveal from './FileGroupItemToolbarReveal';
import { useChat } from '../../../../views/room/contexts/ChatContext';

const FileGroupItemToolbar = lazy(() => import('./FileGroupItemToolbar'));

export type FileGroupItemToolbarHolderProps = {
	message: IMessage;
	attachment: FileAttachmentProps;
};

const FileGroupItemToolbarHolder = ({ message, attachment }: FileGroupItemToolbarHolderProps) => {
	const chat = useChat();
	const [ref, isVisible] = useIsVisible();
	const [isMenuOpen, setIsMenuOpen] = useState(false);

	const showToolbar = isVisible || isMenuOpen;

	const { data, isSuccess } = useQuery({
		queryKey: ['toolbox', message._id, 'message'],
		queryFn: async () => ({
			room: await chat?.data.findRoom(),
			subscription: await chat?.data.findSubscription(),
		}),
		enabled: showToolbar,
	});

	return (
		<FileGroupItemToolbarReveal ref={ref} visible={isMenuOpen}>
			{showToolbar && isSuccess && data.room && (
				<Suspense fallback={null}>
					<FileGroupItemToolbar
						message={message}
						attachment={attachment}
						room={data.room}
						subscription={data.subscription}
						onChangeMenuVisibility={setIsMenuOpen}
					/>
				</Suspense>
			)}
		</FileGroupItemToolbarReveal>
	);
};

export default memo(FileGroupItemToolbarHolder);
