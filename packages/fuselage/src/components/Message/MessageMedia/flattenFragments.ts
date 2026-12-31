import { Children, cloneElement, Fragment, isValidElement, type ReactNode } from 'react';

/**
 * Children with every fragment replaced by its own children, so a fragment of rows or tiles counts as its items. Each
 * element is keyed by its whole key path, so items from different fragments never share a key.
 */
export const flattenFragments = (children: ReactNode, path: readonly (string | null)[] = []): ReactNode[] =>
	Children.toArray(children).flatMap((child) => {
		if (!isValidElement<{ children?: ReactNode }>(child)) {
			return [child];
		}
		const keyPath = [...path, child.key];
		if (child.type === Fragment) {
			return flattenFragments(child.props.children, keyPath);
		}
		return [cloneElement(child, { key: JSON.stringify(keyPath) })];
	});
