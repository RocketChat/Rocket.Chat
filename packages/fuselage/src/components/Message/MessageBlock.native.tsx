import { styled, View } from '@tamagui/core';
import type { ReactNode } from 'react';

export type MessageBlockProps = {
	children?: ReactNode;
	fixedWidth?: boolean;
};

const BlockFrame = styled(View, {
	flexDirection: 'column',

	variants: {
		fixedWidth: {
			true: { maxWidth: 368 },
			false: {},
		},
	} as const,
});

const MessageBlock = ({ children, fixedWidth }: MessageBlockProps) => <BlockFrame fixedWidth={!!fixedWidth}>{children}</BlockFrame>;

export default MessageBlock;
