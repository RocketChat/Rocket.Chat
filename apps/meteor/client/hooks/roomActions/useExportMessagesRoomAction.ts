import { usePermission } from '@rocket.chat/ui-contexts';
import type { RoomToolboxActionConfig } from '@rocket.chat/ui-contexts';
import { lazy, useMemo } from 'react';

import { useRoom } from '../../views/room/contexts/RoomContext';
import { useRoomEncryption } from '../../views/room/Header/icons/useRoomEncryption';

const ExportMessages = lazy(() => import('../../views/room/contextualBar/ExportMessages'));

export const useExportMessagesRoomAction = () => {
	const room = useRoom();
	const encryption = useRoomEncryption(room);
	const permitted = usePermission('mail-messages', room._id) && (encryption === 'clear' || encryption === 'native');

	return useMemo((): RoomToolboxActionConfig | undefined => {
		if (!permitted) {
			return undefined;
		}

		return {
			id: 'export-messages',
			groups: ['channel', 'group', 'direct', 'direct_multiple', 'team'],
			anonymous: true,
			title: 'Export_Messages',
			icon: 'mail',
			tabComponent: ExportMessages,
			full: true,
			order: 13,
			type: 'communication',
		};
	}, [permitted]);
};
