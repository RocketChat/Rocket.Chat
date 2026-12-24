import { memo, useContext } from 'react';

import { MarkupInteractionContext } from '../MarkupInteractionContext.js';
import HighlightedSpan from './HighlightedSpan.js';

export type PlainSpanProps = {
	text: string;
};

const PlainSpan = ({ text }: PlainSpanProps) => {
	const { highlightRegex, markRegex } = useContext(MarkupInteractionContext);

	if (!highlightRegex && !markRegex) {
		return <>{text}</>;
	}

	return <HighlightedSpan text={text} highlightRegex={highlightRegex} markRegex={markRegex} />;
};

export default memo(PlainSpan);
