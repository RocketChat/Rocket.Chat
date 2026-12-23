import type { ReactNode } from 'react';
import { Linking } from 'react-native';

import { Pressable, styled, Text } from '../../../primitives';

export type MessageGenericPreviewTitleProps = {
	externalUrl?: string;
	onClick?: () => void;
	children?: ReactNode;
};

const MessageGenericPreviewTitleFrame = styled(Text, {
	marginBottom: 4,
	fontSize: '0.875rem',
	lineHeight: '1.25rem',
	fontWeight: '400',
	variants: {
		link: {
			text: { color: 'rcx-font-default' },
			link: { color: 'rcx-font-info' },
		},
	},
});

const MessageGenericPreviewTitle = ({ externalUrl, onClick, children }: MessageGenericPreviewTitleProps) => {
	// oxlint-disable-next-line typescript/no-unsafe-return, typescript/no-unsafe-call -- react-native types unavailable in web workspace
	const openUrl = externalUrl ? () => Linking.openURL(externalUrl) : undefined;

	return (
		<Pressable press={{ onPress: onClick ?? openUrl }}>
			<MessageGenericPreviewTitleFrame link={externalUrl ? 'link' : 'text'} numberOfLines={1}>
				{children}
			</MessageGenericPreviewTitleFrame>
		</Pressable>
	);
};

export default MessageGenericPreviewTitle;
