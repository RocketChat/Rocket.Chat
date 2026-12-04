import { Markup } from '@rocket.chat/gazzodown';
import type * as UiKit from '@rocket.chat/ui-kit';
import { useMemo } from 'react';
import { View } from 'react-native';

import type { BlockProps } from './layout';
import { richTextToRuns } from '../../utils/richText/richTextRuns';
import type { MentionNames } from '../../utils/richText/richTextToAst';

const emptyNames: MentionNames = { users: {}, channels: {}, teams: {}, messageLinks: {}, messageLabel: 'message' };

export function RichTextBlock({ block }: BlockProps<UiKit.RichTextBlock>) {
	const runs = useMemo(() => richTextToRuns(block, emptyNames), [block]);

	return (
		<View style={{ gap: 4 }}>
			{runs.map((run, index) => {
				if (run.kind === 'markup') return <Markup key={index} tokens={run.tokens} />;
				return null;
			})}
		</View>
	);
}
