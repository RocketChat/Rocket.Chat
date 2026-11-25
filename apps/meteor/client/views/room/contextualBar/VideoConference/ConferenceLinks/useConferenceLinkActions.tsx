import type { IRoom } from '@rocket.chat/core-typings';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { useCopyWithToast } from '@rocket.chat/ui-client';
import { useRouter, useSetModal } from '@rocket.chat/ui-contexts';
import type { RouterContextValue } from '@rocket.chat/ui-contexts';

import type { ConferenceLink } from './ConferenceLink';
import ConferenceLinkModalWithData from './ConferenceLinkModalWithData';
import DeleteConferenceLinkModalWithData from './DeleteConferenceLinkModalWithData';
import { absoluteUrl } from '../../../../../lib/absoluteUrl';
import { useVideoConfOpenCall } from '../hooks/useVideoConfOpenCall';

const linkAddress = (router: RouterContextValue, link: ConferenceLink) =>
	absoluteUrl(router.buildRoutePath({ name: 'conference', params: { id: link.url } }));

/** What the user can do with the conference links of a room: open and copy them, and create, edit and delete them. */
export const useConferenceLinkActions = (rid: IRoom['_id']) => {
	const router = useRouter();
	const setModal = useSetModal();
	const handleOpenCall = useVideoConfOpenCall();
	const copy = useCopyWithToast();

	const closeModal = useStableCallback(() => setModal(null));

	// Opened in the click itself: a browser refuses a window opened after waiting on anything.
	const onOpen = useStableCallback((link: ConferenceLink) => {
		handleOpenCall(linkAddress(router, link));
	});

	const onCopy = useStableCallback((link: ConferenceLink) => {
		void copy(linkAddress(router, link));
	});

	const onCreate = useStableCallback(() => setModal(<ConferenceLinkModalWithData mode='create' rid={rid} onClose={closeModal} />));

	const onEdit = useStableCallback((link: ConferenceLink) =>
		setModal(<ConferenceLinkModalWithData mode='rename' rid={rid} link={link} onClose={closeModal} />),
	);

	const onDelete = useStableCallback((link: ConferenceLink) =>
		setModal(<DeleteConferenceLinkModalWithData rid={rid} link={link} onClose={closeModal} />),
	);

	return { onOpen, onCopy, onCreate, onEdit, onDelete };
};
