import { useDocumentTitle } from '@rocket.chat/ui-client';
import { useSetting } from '@rocket.chat/ui-contexts';
import type { ReactNode } from 'react';
import { useEffect, useCallback } from 'react';

import { useUnreadMessages } from './hooks/useUnreadMessages';
import RouteTitle from './layout/RouteTitle';

const useRouteTitleFocus = () => {
	return useCallback((node: HTMLElement | null) => {
		if (!node) {
			return;
		}

		// If the parent element has aria-hidden set to true, it means the element is not visible to screen readers.
		// This is a common practice to hide elements that are not currently in use or are not relevant to the user.
		// For example, a modal or popover might be open, and the main content is hidden to keep the user's focus on the modal.
		// Since the title is marked with `tabIndex={-1}`, it is not reachable by keyboard navigation.
		// https://accessibilityinsights.io/info-examples/web/aria-hidden-focus/
		if (node.parentElement?.ariaHidden !== 'true') {
			node.focus();
		}
	}, []);
};

export type DocumentTitleWrapperProps = {
	children?: ReactNode;
};

const DocumentTitleWrapper = ({ children }: DocumentTitleWrapperProps) => {
	useDocumentTitle(useSetting('Site_Name', ''), false);
	const { title, key } = useDocumentTitle(useUnreadMessages(), false);

	const refocusRef = useRouteTitleFocus();

	useEffect(() => {
		document.title = title;
	}, [title]);

	return (
		<>
			<RouteTitle ref={refocusRef} key={key}>
				{title}
			</RouteTitle>
			{children}
		</>
	);
};

export default DocumentTitleWrapper;
