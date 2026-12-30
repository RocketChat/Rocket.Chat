import { useLocationPathname } from '@rocket.chat/ui-contexts';
import type { ReactNode } from 'react';
import { useEffect } from 'react';

import { clientPageAt } from '../../lib/clientPages';
import PageLoading from '../components/PageLoading';

type WorkspacePageProps = {
	/** Shown at an address that belongs to this window and is no conference. */
	notFound: ReactNode;
};

/** An address of the main app: loads the page the server answers it with, which this window's client doesn't have. */
const WorkspacePage = ({ notFound }: WorkspacePageProps) => {
	const pathname = useLocationPathname();
	// Loading an address the server answers with this same page would never end.
	const isElsewhere = clientPageAt(pathname) === 'index.html';

	useEffect(() => {
		if (isElsewhere) {
			window.location.reload();
		}
	}, [isElsewhere]);

	return isElsewhere ? <PageLoading /> : notFound;
};

export default WorkspacePage;
