import { styled, View } from '@tamagui/core';

import type { MessageBlockContract } from './Message.contract';

export type MessageBlockProps = Pick<MessageBlockContract, 'children' | 'fixedWidth'>;

const BlockFrame = styled(View, {
	flexDirection: 'column',

	variants: {
		fixedWidth: {
			true: { maxWidth: 368 },
			false: {},
		},
	} as const,
});

function MessageBlock({ children, fixedWidth }: MessageBlockProps) {
	return <BlockFrame fixedWidth={!!fixedWidth}>{children}</BlockFrame>;
}

export default MessageBlock;
