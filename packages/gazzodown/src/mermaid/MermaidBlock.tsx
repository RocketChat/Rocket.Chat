import type * as MessageParser from '@rocket.chat/message-parser';
import { useThemeMode } from '@rocket.chat/ui-client';
import { useContext, useEffect, useMemo, useState } from 'react';

import CodeBlock from '../code/CodeBlock';
import { MarkupInteractionContext } from '../MarkupInteractionContext';
import type { MermaidImage } from './renderMermaid';
import { getCachedMermaid, renderMermaid } from './renderMermaid';

export type MermaidBlockProps = {
	lines: MessageParser.CodeLine[];
};

/** Shows a mermaid diagram, or its source while it is not drawn, when it cannot be, and when a search has to highlight it. */
const MermaidBlock = ({ lines }: MermaidBlockProps) => {
	const { highlightRegex } = useContext(MarkupInteractionContext);
	const theme = useThemeMode() === 'dark' ? 'dark' : 'default';
	const code = useMemo(() => lines.map((line) => line.value.value).join('\n'), [lines]);

	const [image, setImage] = useState<MermaidImage | undefined>(() => getCachedMermaid(code, theme));

	useEffect(() => {
		let active = true;

		renderMermaid(code, theme).then(
			(image) => active && setImage(image),
			(error: unknown) => {
				console.warn('The mermaid diagram was not drawn', error);
				if (active) {
					setImage(undefined);
				}
			},
		);

		return () => {
			active = false;
		};
	}, [code, theme]);

	if (!image || highlightRegex) {
		return <CodeBlock language='mermaid' lines={lines} />;
	}

	return (
		<img
			src={image.src}
			alt={code}
			width={image.width}
			height={image.height}
			style={{ display: 'block', maxWidth: '100%', height: 'auto' }}
		/>
	);
};

export default MermaidBlock;
