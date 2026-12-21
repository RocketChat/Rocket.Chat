import { memo, useContext } from 'react';

import { MarkupInteractionContext } from '../MarkupInteractionContext';
import HighlightedSpan from './HighlightedSpan';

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
