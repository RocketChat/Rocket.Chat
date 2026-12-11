import type { IRoom, IMessage } from '@rocket.chat/core-typings';
import { isTruthy } from '@rocket.chat/tools';
import { GenericMenu, type GenericMenuItemProps } from '@rocket.chat/ui-client';
import { MessageComposerAction, MessageComposerActionsDivider } from '@rocket.chat/ui-composer';
import { useLayoutHiddenActions } from '@rocket.chat/ui-contexts';
import type { MouseEvent } from 'react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { useAudioMessageAction } from './hooks/useAudioMessageAction';
import { useCreateDiscussionAction } from './hooks/useCreateDiscussionAction';
import { useFileUploadAction } from './hooks/useFileUploadAction';
import { useMessageboxAppsActionButtons } from './hooks/useMessageboxAppsActionButtons';
import { useShareLocationAction } from './hooks/useShareLocationAction';
import { useTimestampAction } from './hooks/useTimestampAction';
import { useVideoMessageAction } from './hooks/useVideoMessageAction';
import { messageBox } from '../../../../../lib/messageBox';
import { roomTakesFiles } from '../../../../../lib/rooms/roomTakesFiles';
import { useChat } from '../../../contexts/ChatContext';
import { useRoom } from '../../../contexts/RoomContext';

export type MessageBoxActionsToolbarProps = {
	canSend: boolean;
	isMicrophoneDenied: boolean;
	variant: 'small' | 'large';
	isRecording: boolean;
	rid: IRoom['_id'];
	tmid?: IMessage['_id'];
	isEditing: boolean;
};

const isHidden = (hiddenActions: Array<string>, action: GenericMenuItemProps) => {
	if (!action) {
		return true;
	}
	return hiddenActions.includes(action.id);
};

const MessageBoxActionsToolbar = ({
	canSend,
	isRecording,
	rid,
	tmid,
	variant = 'large',
	isMicrophoneDenied,
	isEditing = false,
}: MessageBoxActionsToolbarProps) => {
	const { t } = useTranslation();
	const chatContext = useChat();

	if (!chatContext) {
		throw new Error('useChat must be used within a ChatProvider');
	}

	const room = useRoom();

	const disableBasicActions = !canSend || isRecording || isEditing;
	const takesFiles = roomTakesFiles(room);
	const withoutFiles = (action: GenericMenuItemProps): GenericMenuItemProps =>
		takesFiles ? action : { ...action, disabled: true, tooltip: t('XMPP_Files_Not_Shared') };

	const audioMessageAction = withoutFiles(useAudioMessageAction(disableBasicActions || isMicrophoneDenied, isMicrophoneDenied));
	const videoMessageAction = withoutFiles(useVideoMessageAction(disableBasicActions));
	const fileUploadAction = withoutFiles(useFileUploadAction(disableBasicActions));
	const createDiscussionAction = useCreateDiscussionAction(disableBasicActions, room);
	const shareLocationAction = useShareLocationAction(disableBasicActions, room, tmid);
	const timestampAction = useTimestampAction(!canSend || isRecording, chatContext.composer);

	const apps = useMessageboxAppsActionButtons();
	const { composerToolbox: hiddenActions } = useLayoutHiddenActions();

	const allActions = {
		...(!isHidden(hiddenActions, audioMessageAction) && { audioMessageAction }),
		...(!isHidden(hiddenActions, videoMessageAction) && { videoMessageAction }),
		...(!isHidden(hiddenActions, fileUploadAction) && { fileUploadAction }),
		...(!isHidden(hiddenActions, createDiscussionAction) && { createDiscussionAction }),
		...(!isHidden(hiddenActions, shareLocationAction) && { shareLocationAction }),
		...(timestampAction && !isHidden(hiddenActions, timestampAction) && { timestampAction }),
	};

	const featured = [];
	const createNew = [];
	const share = [];
	const insert = [];

	createNew.push(allActions.createDiscussionAction);

	if (allActions.timestampAction) {
		insert.push(allActions.timestampAction);
	}

	if (variant === 'small') {
		featured.push(allActions.audioMessageAction, allActions.fileUploadAction);
		createNew.push(allActions.videoMessageAction);
	} else {
		featured.push(allActions.audioMessageAction, allActions.videoMessageAction, allActions.fileUploadAction);
	}

	share.push(allActions.shareLocationAction);

	const groups = {
		...(apps.isSuccess &&
			apps.data.length > 0 && {
				Apps: apps.data,
			}),
		...messageBox.actions.get(),
	};
	const messageBoxActions = Object.entries(groups).map(([name, group]) => {
		const items: GenericMenuItemProps[] = group
			.filter((item) => !hiddenActions.includes(item.id))
			.map((item) => ({
				id: item.id,
				icon: item.icon,
				content: t(item.label),
				onClick: (event?: MouseEvent<HTMLElement>) =>
					item.action({
						rid,
						tmid,
						event: event as unknown as Event,
						chat: chatContext,
					}),
				gap: Boolean(!item.icon),
				disabled: disableBasicActions,
			}));

		return {
			title: t(name),
			items: items || [],
		};
	});

	const createNewFiltered = createNew.filter(isTruthy);
	const shareFiltered = share.filter(isTruthy);
	const insertFiltered = insert.filter(isTruthy);

	const renderAction = ({ id, icon, content, tooltip, disabled, onClick }: GenericMenuItemProps) => {
		if (!icon) {
			return;
		}

		return (
			<MessageComposerAction
				key={id}
				icon={icon}
				data-qa-id={id}
				title={tooltip ?? (content as string)}
				disabled={disabled}
				onClick={onClick}
			/>
		);
	};

	return (
		<>
			<MessageComposerActionsDivider />
			{featured.map((action) => action && renderAction(action))}
			<GenericMenu
				disabled={isRecording || !canSend}
				data-qa-id='menu-more-actions'
				detached
				icon='plus'
				sections={[
					{ title: t('Create_new'), items: createNewFiltered },
					{ title: t('Share'), items: shareFiltered },
					...(insertFiltered.length > 0 ? [{ title: t('Insert'), items: insertFiltered }] : []),
					...messageBoxActions,
				]}
				title={t('More_actions')}
			/>
		</>
	);
};

export default memo(MessageBoxActionsToolbar);
