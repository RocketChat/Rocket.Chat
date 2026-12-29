import { useMergedRefs } from '@rocket.chat/fuselage-hooks';
import type { CSSProperties, ReactNode, Ref } from 'react';

import type { ItemListNavigationOptions } from '../hooks/useItemListNavigation';
import { useItemListNavigation } from '../hooks/useItemListNavigation';

export type NavigableListProps = {
	'ref'?: Ref<HTMLDivElement>;
	'aria-label': string;
	'style'?: CSSProperties;
	'data-testid'?: string;
	/** Which element of a row takes the focus. By default, the link of an `Item`. Pass a module-level function. */
	'isItem'?: ItemListNavigationOptions['isItem'];
	/** Selects the element that bounds a row. By default, an `Item` or an item group header. Pass a module-level string. */
	'rowSelector'?: ItemListNavigationOptions['rowSelector'];
	'children'?: ReactNode;
};

/**
 * A `role='list'` container whose rows the arrow keys move between, such as the `List` of a virtualized list. The rows are
 * `Item`s unless `isItem` and `rowSelector` say otherwise, as for the rows of messages (`isMessageRow`, `messageRowSelector`).
 */
const NavigableList = ({ ref, isItem, rowSelector, ...props }: NavigableListProps) => {
	const navigationRef = useItemListNavigation({ isItem, rowSelector });
	const mergedRef = useMergedRefs(ref, navigationRef);

	return <div role='list' ref={mergedRef} {...props} />;
};

export default NavigableList;
