import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import RemotePeopleView from './people/RemotePeopleView';
import RemoteRoomsView from './rooms/RemoteRoomsView';
import { PageTabs } from '../../../../components/PageTabs';

type ServersView = 'rooms' | 'people';

/** Rooms and people on other XMPP servers: join or browse rooms, search a server's users (fmn-spiral-6 remote-rooms R8) */
const ServersTab = () => {
	const { t } = useTranslation();
	const [view, setView] = useState<ServersView>('rooms');

	return (
		<>
			<PageTabs<ServersView>
				items={[
					{ id: 'rooms', label: t('Rooms') },
					{ id: 'people', label: t('People') },
				]}
				selected={view}
				onSelect={setView}
			/>
			{view === 'rooms' && <RemoteRoomsView />}
			{view === 'people' && <RemotePeopleView />}
		</>
	);
};

export default ServersTab;
