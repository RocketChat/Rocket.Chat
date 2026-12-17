import { ShortcutScopeProvider } from '@rocket.chat/ui-client';

import ConferenceLinkRouteContent from './ConferenceLinkRouteContent';

const ConferenceLinkRoute = () => (
	<ShortcutScopeProvider scope='conference'>
		<ConferenceLinkRouteContent />
	</ShortcutScopeProvider>
);

export default ConferenceLinkRoute;
