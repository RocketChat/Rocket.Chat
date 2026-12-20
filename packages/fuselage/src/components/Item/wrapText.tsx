import { Children, Fragment, isValidElement } from 'react';
import type { ReactNode } from 'react';

/**
 * Puts each run of text in a span, for a part that is a `View`: a text node cannot be its child. The span lays out as the text did.
 */
export const wrapText = (children: ReactNode): ReactNode[] => {
	const parts: ReactNode[] = [];
	let run: ReactNode[] = [];
	const flush = () => {
		if (run.length) parts.push(<span key={`text-${parts.length}`}>{run}</span>);
		run = [];
	};
	for (const child of Children.toArray(children)) {
		if (typeof child === 'string' || typeof child === 'number') {
			run.push(child);
			continue;
		}
		flush();
		if (isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment) {
			parts.push(<Fragment key={child.key}>{wrapText(child.props.children)}</Fragment>);
		} else {
			parts.push(child);
		}
	}
	flush();
	return parts;
};
