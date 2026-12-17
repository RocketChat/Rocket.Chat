import { ConferenceLinkPreflight, ConferenceNotStarted, ConferenceStatePage } from '@rocket.chat/ui-conference/window';
import { useTranslation } from 'react-i18next';

import PageLoading from '../../components/PageLoading';
import { isRefusal } from '../../lib/utils/isRefusal';
import ConferenceUnauthorizedPage from './ConferenceUnauthorizedPage';
import { useConferenceLink } from './hooks/useConferenceLink';
import { useConfinedNavigation } from './hooks/useConfinedNavigation';
import { closeCallWindow } from './lib/callWindow';
import { conferencePreflightMedia } from './lib/conferencePreflightMedia';
import { startErrorReason } from './lib/startErrorReason';

export type ConferenceLinkPageProps = {
	url: string;
};

/**
 * A conference link with nothing live: the preflight to start its conference for someone who may, and the
 * "not started yet" page for everyone else.
 */
const ConferenceLinkPage = ({ url }: ConferenceLinkPageProps) => {
	// The preflight is the whole page, but the window is still the call's: a stray link must not navigate it.
	useConfinedNavigation();

	const { t } = useTranslation();
	const { title, canStart, unavailableReason, canRing, capabilities, loading, error, retry, starting, startError, resetStart, start } =
		useConferenceLink(url);

	const failure = error ?? startError;
	const reason = unavailableReason ?? startErrorReason(failure);

	if (reason) {
		return (
			<ConferenceStatePage
				icon='warning'
				title={t('Something_went_wrong')}
				subtitle={t(reason)}
				action={{ label: t('Close'), onClick: closeCallWindow }}
			/>
		);
	}

	if (error && isRefusal(error)) {
		return <ConferenceUnauthorizedPage />;
	}

	if (failure) {
		return (
			<ConferenceStatePage
				icon='warning'
				title={t('Something_went_wrong')}
				action={{ label: t('Retry'), onClick: error ? retry : resetStart }}
			/>
		);
	}

	if (loading) {
		return <PageLoading />;
	}

	if (!canStart) {
		return <ConferenceNotStarted title={title} onClose={closeCallWindow} />;
	}

	return (
		<ConferenceLinkPreflight
			title={title}
			capabilities={capabilities}
			media={conferencePreflightMedia}
			canChooseRinging={canRing}
			confirming={starting}
			onConfirm={(preferences, ring) => start({ state: preferences, ring })}
			onCancel={closeCallWindow}
		/>
	);
};

export default ConferenceLinkPage;
