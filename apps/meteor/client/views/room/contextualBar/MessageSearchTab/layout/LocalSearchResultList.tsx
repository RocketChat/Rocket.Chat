import { useMergedRefs } from '@rocket.chat/fuselage-hooks';
import type { CSSProperties, ReactNode, Ref } from 'react';

import { useMessageRowListNavigation } from '../../../../../hooks/useMessageRowListNavigation';

export type LocalSearchResultListProps = {
	'ref'?: Ref<HTMLDivElement>;
	'style'?: CSSProperties;
	'data-testid'?: string;
	'children'?: ReactNode;
};

/** The `List` of the virtualized local search hits: a `role='list'` whose rows are messages, so the arrow keys move between them. */
const LocalSearchResultList = ({ ref, style, 'data-testid': dataTestId, children }: LocalSearchResultListProps) => {
	const navigationRef = useMessageRowListNavigation();
	const mergedRef = useMergedRefs(ref, navigationRef);

	return (
		<div role='list' ref={mergedRef} style={style} data-testid={dataTestId} data-qa='local-message-search-results'>
			{children}
		</div>
	);
};

export default LocalSearchResultList;
