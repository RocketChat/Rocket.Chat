import { ShortcutScopeProvider } from '@rocket.chat/ui-client';

import ConferenceRouteContent from './ConferenceRouteContent';

const ConferenceRoute = () => (
	<ShortcutScopeProvider scope='conference'>
		<ConferenceRouteContent />
	</ShortcutScopeProvider>
);

export default ConferenceRoute;
