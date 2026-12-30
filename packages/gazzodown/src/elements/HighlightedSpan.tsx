import type { ReactNode } from 'react';
import { Fragment, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

type HighlightedSpanProps = {
	text: string;
	highlightRegex?: () => RegExp;
	markRegex?: () => RegExp;
};

const HighlightedSpan = ({ text, highlightRegex, markRegex }: HighlightedSpanProps) => {
	const { t } = useTranslation();

	const content = useMemo(() => {
		if (highlightRegex) {
			const chunks = text.split(highlightRegex());
			const head = chunks.shift() ?? '';

			return (
				<>
					<>{head}</>
					{chunks.map((chunk, i) => {
						if (i % 2 === 0) {
							return (
								<mark title={t('Highlighted_chosen_word')} key={i} className='highlight-text'>
									{chunk}
								</mark>
							);
						}

						return <Fragment key={i}>{chunk}</Fragment>;
					})}
				</>
			);
		}

		if (markRegex) {
			const chunks: ReactNode[] = [];
			let end = 0;

			for (const match of text.matchAll(markRegex())) {
				if (!match[0]) {
					continue;
				}

				chunks.push(text.slice(end, match.index), <mark key={match.index}>{match[0]}</mark>);
				end = match.index + match[0].length;
			}

			return (
				<>
					{chunks}
					{text.slice(end)}
				</>
			);
		}

		return text;
	}, [highlightRegex, markRegex, text, t]);

	return <>{content}</>;
};

export default HighlightedSpan;
