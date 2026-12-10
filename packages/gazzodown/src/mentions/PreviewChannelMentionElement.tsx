import { memo, useContext } from 'react';

import { MarkupInteractionContext } from '../MarkupInteractionContext.js';

export type PreviewChannelMentionElementProps = {
	mention: string;
};

const PreviewChannelMentionElement = ({ mention }: PreviewChannelMentionElementProps) => {
	const { resolveChannelMention } = useContext(MarkupInteractionContext);
	const resolved = resolveChannelMention?.(mention);

	return <>#{resolved?.fname ?? mention}</>;
};

export default memo(PreviewChannelMentionElement);
