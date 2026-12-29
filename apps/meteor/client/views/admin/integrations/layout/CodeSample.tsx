import { Box } from '@rocket.chat/fuselage';
import DOMPurify from 'dompurify';
import type { ReactNode } from 'react';

export type CodeSampleProps =
	| {
			/** A short value shown as inline code. */
			children: ReactNode;
			highlighted?: never;
	  }
	| {
			/** Syntax-highlighted HTML shown as a code block; it is sanitized before rendering. */
			highlighted: string;
			children?: never;
	  };

/**
 * A value or a payload an integration sends or receives, set as code across the field's width.
 */
const CodeSample = ({ children, highlighted }: CodeSampleProps) => (
	<Box withRichContent fontScale='p2' flexGrow={1}>
		{highlighted === undefined ? (
			<code>{children}</code>
		) : (
			<pre>
				<code dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(highlighted) }} />
			</pre>
		)}
	</Box>
);

export default CodeSample;
