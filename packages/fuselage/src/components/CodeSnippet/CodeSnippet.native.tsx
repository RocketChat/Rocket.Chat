import type { ReactNode } from 'react';
import { Platform } from 'react-native';

import { styled, Text, View } from '../../primitives';
import { Button } from '../Button';
import type { CodeSnippetContract } from './CodeSnippet.contract';

export type CodeSnippetProps = CodeSnippetContract & {
	children?: ReactNode;
	onPress?: () => void;
	testID?: string;
};

const CodeSnippetFrame = styled(View, {
	flexDirection: 'row',
	alignItems: 'center',
	justifyContent: 'space-between',
	minHeight: 60,
	width: '100%',
	padding: 16,
	borderRadius: 'medium',
	backgroundColor: 'rcx-surface-neutral',
});

const CodeSnippetCode = styled(Text, {
	flex: 1,
	marginRight: 8,
	fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
	fontSize: '0.875rem',
	color: 'rcx-font-default',
});

function CodeSnippet({ children, onPress, buttonText = 'Copy', buttonDisabled = false, testID }: CodeSnippetProps) {
	return (
		<CodeSnippetFrame testID={testID}>
			<CodeSnippetCode>{children}</CodeSnippetCode>
			{onPress && (
				<Button size='small' variant='primary' onPress={onPress} disabled={buttonDisabled}>
					{buttonText}
				</Button>
			)}
		</CodeSnippetFrame>
	);
}

export default CodeSnippet;
