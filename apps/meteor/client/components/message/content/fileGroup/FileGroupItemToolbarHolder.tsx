import type { FileAttachmentProps, IMessage } from '@rocket.chat/core-typings';
import { useIsVisible } from '@rocket.chat/ui-client';
import { memo, useState } from 'react';

import FileGroupItemToolbarLoader from './FileGroupItemToolbarLoader';
import FileGroupItemToolbarReveal from './FileGroupItemToolbarReveal';

export type FileGroupItemToolbarHolderProps = {
	message: IMessage;
	attachment: FileAttachmentProps;
};

const FileGroupItemToolbarHolder = ({ message, attachment }: FileGroupItemToolbarHolderProps) => {
	const [ref, isVisible] = useIsVisible();
	const [isMenuOpen, setIsMenuOpen] = useState(false);

	return (
		<FileGroupItemToolbarReveal ref={ref} visible={isMenuOpen}>
			<FileGroupItemToolbarLoader
				message={message}
				attachment={attachment}
				enabled={isVisible || isMenuOpen}
				onChangeMenuVisibility={setIsMenuOpen}
			/>
		</FileGroupItemToolbarReveal>
	);
};

export default memo(FileGroupItemToolbarHolder);
