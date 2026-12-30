import type { IRoom } from '@rocket.chat/core-typings';
import { useRoomToolbox } from '@rocket.chat/ui-contexts';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { useHideRoomAction } from '../../../../../hooks/useHideRoomAction';
import { useDeleteRoom } from '../../../../hooks/roomActions/useDeleteRoom';
import { useRoomEncryptionDetails } from '../../../Header/icons/useRoomEncryptionDetails';
import { useRoomConvertToTeam } from './actions/useRoomConvertToTeam';
import { useRoomLeave } from './actions/useRoomLeave';
import { useRoomMoveToTeam } from './actions/useRoomMoveToTeam';

type UseRoomActionsOptions = {
	onClickEnterRoom?: () => void;
	onClickEdit?: () => void;
	resetState?: () => void;
};

export const useRoomActions = (room: IRoom, options: UseRoomActionsOptions) => {
	const { onClickEnterRoom, onClickEdit, resetState } = options;

	const { t } = useTranslation();

	const { encrypted, open } = useRoomEncryptionDetails(room);
	const { actions, openTab } = useRoomToolbox();
	const showMembers = encrypted && !onClickEnterRoom && actions.some(({ id, disabled }) => id === 'members-list' && !disabled);
	const handleLeave = useRoomLeave(room);
	const { handleDelete, canDeleteRoom } = useDeleteRoom(room, { reload: resetState });
	const handleMoveToTeam = useRoomMoveToTeam(room);
	const handleConvertToTeam = useRoomConvertToTeam(room);
	const handleHide = useHideRoomAction({ rid: room._id, type: room.t, name: room.name ?? '' });

	return useMemo(() => {
		const memoizedActions = {
			items: [
				...(showMembers
					? [{ id: 'members-list', content: t('Members'), icon: 'members' as const, onClick: () => openTab('members-list') }]
					: []),
				...(encrypted ? [{ id: 'encryption-details', content: t('E2E_room_details'), icon: 'key' as const, onClick: open }] : []),
				{
					id: 'hide',
					content: t('Hide'),
					icon: 'eye-off' as const,
					onClick: handleHide,
				},

				...(onClickEnterRoom
					? [
							{
								id: 'enter',
								content: t('Enter'),
								icon: 'login' as const,
								onClick: onClickEnterRoom,
							},
						]
					: []),
				...(onClickEdit
					? [
							{
								id: 'edit',
								content: t('Edit'),
								icon: 'edit' as const,
								onClick: onClickEdit,
							},
						]
					: []),
				...(handleLeave
					? [
							{
								id: 'leave',
								content: t('Leave'),
								icon: 'sign-out' as const,
								onClick: handleLeave,
							},
						]
					: []),
				...(handleMoveToTeam
					? [
							{
								id: 'move_channel_team',
								content: t('Teams_move_channel_to_team'),
								icon: 'team-arrow-right' as const,
								onClick: handleMoveToTeam,
							},
						]
					: []),
				...(handleConvertToTeam
					? [
							{
								id: 'convert_channel_team',
								content: t('Teams_convert_channel_to_team'),
								icon: 'team' as const,
								onClick: handleConvertToTeam,
							},
						]
					: []),
				...(canDeleteRoom
					? [
							{
								id: 'delete',
								content: t('Delete'),
								icon: 'trash' as const,
								onClick: handleDelete,
								variant: 'danger',
							},
						]
					: []),
			],
		};

		return memoizedActions;
	}, [
		canDeleteRoom,
		encrypted,
		handleConvertToTeam,
		handleDelete,
		handleHide,
		handleLeave,
		handleMoveToTeam,
		onClickEdit,
		onClickEnterRoom,
		open,
		openTab,
		showMembers,
		t,
	]);
};
