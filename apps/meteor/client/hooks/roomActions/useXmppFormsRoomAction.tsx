import { useEndpoint, useSetModal, useSetting } from '@rocket.chat/ui-contexts';
import type { RoomToolboxActionConfig } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';
import { lazy, useMemo } from 'react';

import { xmppFormsQueryKeys } from '../../lib/queryKeys';
import { useRoom } from '../../views/room/contexts/RoomContext';

const FillXmppFormModal = lazy(() => import('../../views/room/modals/FillXmppFormModal'));

/** How long a room's forms are reused before they are asked for again */
const FORMS_STALE_TIME = 5 * 60_000;

/**
 * Offers the forms whose completed forms land in the room, in the room's kebab menu (fmn-spiral-6 pubsub-forms R9).
 */
export const useXmppFormsRoomAction = () => {
	const room = useRoom();
	const xmppOn = useSetting('XMPP_Server_Enabled', false);
	const formsOn = useSetting('XMPP_Server_Forms', false);
	const setModal = useSetModal();
	const getForms = useEndpoint('GET', '/v1/xmpp/forms.forRoom');

	const mayHaveForms = xmppOn && formsOn && (room.t === 'c' || room.t === 'p') && !room.encrypted;
	const { data: forms } = useQuery({
		queryKey: xmppFormsQueryKeys.room(room._id),
		queryFn: async () => (await getForms({ rid: room._id })).forms,
		enabled: mayHaveForms,
		staleTime: FORMS_STALE_TIME,
	});

	return useMemo((): RoomToolboxActionConfig | undefined => {
		if (!mayHaveForms || !forms?.length) {
			return undefined;
		}

		return {
			id: 'xmpp-forms',
			groups: ['channel', 'group', 'team'],
			title: 'XMPP_Form_Fill_In',
			icon: 'clipboard',
			order: 14,
			type: 'communication',
			action: () => setModal(<FillXmppFormModal room={room} forms={forms} onClose={() => setModal(null)} />),
		};
	}, [mayHaveForms, forms, room, setModal]);
};
