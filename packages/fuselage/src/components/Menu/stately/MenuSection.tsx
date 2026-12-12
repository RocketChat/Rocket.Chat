import type { MultipleSelection, SectionProps, SelectionMode } from '@react-types/shared';
import { Children } from 'react';

import type { PartialNode } from './PartialNode';

export type MenuSectionProps<T> = SectionProps<T> &
	Pick<MultipleSelection, 'selectedKeys' | 'defaultSelectedKeys' | 'onSelectionChange' | 'disallowEmptySelection'> & {
		/**
		 * How the rows of this section are chosen, apart from the rest of the menu: `none` makes them plain commands,
		 * `single` a group of radios and `multiple` checkboxes. Left out, the section follows the menu's own selection, and
		 * its other selection props are ignored.
		 */
		selectionMode?: SelectionMode;
	};

function MenuSection<T>(_props: MenuSectionProps<T>) {
	return null;
}

MenuSection.getCollectionNode = function* getCollectionNode<T>(props: MenuSectionProps<T>): Generator<PartialNode<T>> {
	const { children, title, items } = props;
	yield {
		'type': 'section',
		props,
		'hasChildNodes': true,
		'rendered': title,
		'aria-label': props['aria-label'],
		*'childNodes'() {
			if (typeof children === 'function') {
				if (!items) {
					throw new Error('props.children was a function but props.items is missing');
				}

				for (const item of items) {
					yield {
						type: 'item',
						value: item,
						element: children(item),
					};
				}
			} else {
				const items: PartialNode<T>[] = [];
				Children.forEach(children, (child) => {
					items.push({
						type: 'item',
						element: child ?? undefined,
					});
				});

				yield* items;
			}
		},
	};
};

export default MenuSection;
