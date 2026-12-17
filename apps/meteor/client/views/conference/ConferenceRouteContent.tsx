import { ConferenceViewport, ConferenceWindow } from '@rocket.chat/ui-conference/window';
import { useRouteParameter, useSearchParameter } from '@rocket.chat/ui-contexts';

import PageLoading from '../../components/PageLoading';
import { useKeyboardShortcutsHotkey } from '../root/hooks/useKeyboardShortcutsHotkey';
import AuthenticationCheck from '../root/MainLayout/AuthenticationCheck';
import ConferencePage from './ConferencePage';
import ConferencePageError from './ConferencePageError';
import ConferenceStartPage from './ConferenceStartPage';
import { NEW_CONFERENCE_ID } from './lib/callWindow';
import ConferenceProvider from './providers/ConferenceProvider';

const ConferenceRouteContent = () => {
	const id = useRouteParameter('id');
	const callUrlParam = useSearchParameter('callUrl');
	const rid = useSearchParameter('rid');

	useKeyboardShortcutsHotkey('conference');

	if (callUrlParam) {
		return (
			<AuthenticationCheck guest loadingElement={<PageLoading />}>
				<ConferencePage />
			</AuthenticationCheck>
		);
	}

	if (id === NEW_CONFERENCE_ID && rid) {
		return (
			<AuthenticationCheck guest={false} loadingElement={<PageLoading />}>
				<ConferenceViewport>
					<ConferenceStartPage rid={rid} />
				</ConferenceViewport>
			</AuthenticationCheck>
		);
	}

	if (id) {
		return (
			<AuthenticationCheck guest={false} loadingElement={<PageLoading />}>
				<ConferenceViewport>
					{/* The window is the package's and reaches nothing; everything it is told comes from here. */}
					<ConferenceProvider callId={id}>
						<ConferenceWindow />
					</ConferenceProvider>
				</ConferenceViewport>
			</AuthenticationCheck>
		);
	}

	return (
		<ConferenceViewport>
			<ConferencePageError />
		</ConferenceViewport>
	);
};

export default ConferenceRouteContent;
