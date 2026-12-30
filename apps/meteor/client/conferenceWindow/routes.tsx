import { lazy } from 'react';

import { appLayout } from '../lib/appLayout';
import { preloadedLazy } from '../lib/preloadedLazy';
import { router } from '../providers/RouterProvider';
import WorkspacePage from './WorkspacePage';

const ConferenceRoute = preloadedLazy(() => import('../views/conference/ConferenceRoute'));
const NotFoundPage = lazy(() => import('../views/notFound/NotFoundPage'));

const workspacePage = <WorkspacePage notFound={appLayout.wrap(<NotFoundPage />, { standalone: true })} />;

router.defineRoutes([
	{
		path: '/conference/:id',
		id: 'conference',
		element: appLayout.wrap(<ConferenceRoute />, { standalone: true }),
	},
	{ path: '/home', id: 'home', element: workspacePage },
	{ path: '/login', id: 'login', element: workspacePage },
	{ path: '*', id: 'not-found', element: workspacePage },
]);
