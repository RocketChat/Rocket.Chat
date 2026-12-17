import { ConferenceViewport } from '@rocket.chat/ui-conference/window';
import { useRouteParameter } from '@rocket.chat/ui-contexts';

import PageLoading from '../../components/PageLoading';
import { useKeyboardShortcutsHotkey } from '../root/hooks/useKeyboardShortcutsHotkey';
import AuthenticationCheck from '../root/MainLayout/AuthenticationCheck';
import ConferenceLinkPage from './ConferenceLinkPage';
import ConferencePageError from './ConferencePageError';

const ConferenceLinkRouteContent = () => {
	const url = useRouteParameter('url');

	useKeyboardShortcutsHotkey('conference');

	if (!url) {
		return (
			<ConferenceViewport>
				<ConferencePageError />
			</ConferenceViewport>
		);
	}

	return (
		<AuthenticationCheck guest={false} loadingElement={<PageLoading />}>
			<ConferenceViewport>
				<ConferenceLinkPage url={url} />
			</ConferenceViewport>
		</AuthenticationCheck>
	);
};

export default ConferenceLinkRouteContent;
