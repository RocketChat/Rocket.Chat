import type { AnchorHTMLAttributes, HTMLAttributes } from 'react';
import { Linking, Pressable } from 'react-native';

import { Box } from '../../Box/index.js';

export type MessageGenericPreviewTitleProps = {
	externalUrl?: string;
} & HTMLAttributes<HTMLSpanElement> &
	AnchorHTMLAttributes<HTMLAnchorElement>;

const MessageGenericPreviewTitle = ({ externalUrl, children, className: _className, ...props }: MessageGenericPreviewTitleProps) => {
	const content = (
		<Box {...props} fontScale='p2' color={externalUrl ? 'info' : 'default'} numberOfLines={1} mbe='x4'>
			{children}
		</Box>
	);

	if (externalUrl) {
		// oxlint-disable-next-line typescript/no-unsafe-return, typescript/no-unsafe-call -- react-native types unavailable in web workspace
		return <Pressable onPress={() => Linking.openURL(externalUrl)}>{content}</Pressable>;
	}

	return content;
};

export default MessageGenericPreviewTitle;
