import { css } from '@rocket.chat/css-in-js';
import { IconButton, Box, useStyle } from '@rocket.chat/fuselage';
import type * as MessageParser from '@rocket.chat/message-parser';
import { useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import hljs from 'highlight.js';
import { Fragment, useContext, useLayoutEffect, useMemo, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { MarkupInteractionContext } from '../MarkupInteractionContext.js';
import { codeBlockClassName, highlightCode } from './highlightCode.js';

export type CodeBlockProps = {
	language?: string;
	lines: MessageParser.CodeLine[];
};

const onHoverStyle = css`
	opacity: 0;
	user-select: none;

	[data-code-block-wrapper]:hover &,
	[data-code-block-wrapper]:focus-within & {
		opacity: 1;
	}
`;

const CodeBlock = ({ lines = [], language }: CodeBlockProps) => {
	const ref = useRef<HTMLElement>(null);
	const onHoverClassName = useStyle(onHoverStyle);

	const { highlightRegex } = useContext(MarkupInteractionContext);
	const { t } = useTranslation();
	const dispatchToastMessage = useToastMessageDispatch();

	const code = useMemo(() => lines.map((line) => line.value.value).join('\n'), [lines]);

	const content = useMemo(() => {
		const regex = highlightRegex?.();

		if (regex) {
			const chunks = code.split(regex);
			const head = chunks.shift() ?? '';

			return (
				<>
					<>{head}</>
					{chunks.map((chunk, i) => {
						if (i % 2 === 0) {
							return (
								<mark key={i} className='highlight-text'>
									{chunk}
								</mark>
							);
						}

						return <Fragment key={i}>{chunk}</Fragment>;
					})}
				</>
			);
		}

		return code;
	}, [code, highlightRegex]);

	const highlighted = useMemo(() => (highlightRegex ? undefined : highlightCode(language, code)), [highlightRegex, language, code]);

	useLayoutEffect(() => {
		const element = ref.current;

		if (!element || highlighted) {
			return;
		}

		hljs.highlightElement(element);
		if (!element.classList.contains('hljs')) {
			element.classList.add('hljs');
		}
	}, [language, content, highlighted]);

	const handleCopy = useCallback(async () => {
		try {
			await navigator.clipboard.writeText(code);
			dispatchToastMessage({ type: 'success', message: t('Copied') });
		} catch (error) {
			dispatchToastMessage({ type: 'error', message: error instanceof Error ? error.message : t('Failed_to_copy') });
		}
	}, [code, dispatchToastMessage, t]);

	return (
		<Box is='pre' position='relative' data-code-block-wrapper role='region'>
			<Box is='span' position='absolute' insetInlineEnd={0} margin={8}>
				<IconButton
					icon='copy'
					size='small'
					className={onHoverClassName}
					title={t('Copy')}
					onClick={() => {
						void handleCopy();
					}}
				/>
			</Box>
			<span className='copyonly'>```</span>
			{highlighted ? (
				<code
					key={`highlighted-${language}${code}`}
					className={highlighted.className}
					dangerouslySetInnerHTML={{ __html: highlighted.html }}
				/>
			) : (
				<code key={`marked-${language}${code}`} ref={ref} className={codeBlockClassName(language)}>
					{content}
				</code>
			)}
			<span className='copyonly'>```</span>
		</Box>
	);
};

export default CodeBlock;
