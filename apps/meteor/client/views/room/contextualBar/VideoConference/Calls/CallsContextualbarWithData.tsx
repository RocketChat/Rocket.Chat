import { useRoomToolbox } from '@rocket.chat/ui-contexts';

import CallsContextualbar from './CallsContextualbar';
import { CALLS_TOOLBOX_TAB_ID } from './callsToolboxTab';
import { useCallsTabs } from './useCallsTabs';
import ConferenceLinkListWithData from '../ConferenceLinks/ConferenceLinkListWithData';
import VideoConfListWithData from '../VideoConfList';

/** The calls panel of the open room, on the tab its address asks for while the room offers that tab. */
const CallsContextualbarWithData = () => {
	const { context, openTab, closeTab } = useRoomToolbox();
	const tabs = useCallsTabs();
	const selectedTab = tabs.find((tab) => tab === context) ?? tabs[0];

	if (!selectedTab) {
		return null;
	}

	return (
		<CallsContextualbar tabs={tabs} selectedTab={selectedTab} onSelectTab={(tab) => openTab(CALLS_TOOLBOX_TAB_ID, tab)} onClose={closeTab}>
			{selectedTab === 'links' ? <ConferenceLinkListWithData /> : <VideoConfListWithData />}
		</CallsContextualbar>
	);
};

export default CallsContextualbarWithData;
