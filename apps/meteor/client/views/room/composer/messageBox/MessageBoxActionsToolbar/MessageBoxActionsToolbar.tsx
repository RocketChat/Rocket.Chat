import type { IRoom, IMessage } from '@rocket.chat/core-typings';
import { isTruthy } from '@rocket.chat/tools';
import { GenericMenu, type GenericMenuItemProps } from '@rocket.chat/ui-client';
import { MessageComposerAction, MessageComposerActionsDivider } from '@rocket.chat/ui-composer';
import { useLayoutHiddenActions } from '@rocket.chat/ui-contexts';
import type { MouseEvent, RefObject } from 'react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { messageBox } from '../../../../../lib/messageBox';
import { useChat } from '../../../contexts/ChatContext';
import { useRoom } from '../../../contexts/RoomContext';
import type { Recording } from '../Recording';
import { useAudioMessageAction } from './hooks/useAudioMessageAction';
import { useCreateDiscussionAction } from './hooks/useCreateDiscussionAction';
import { useFileUploadAction } from './hooks/useFileUploadAction';
import { useMessageboxAppsActionButtons } from './hooks/useMessageboxAppsActionButtons';
import { useShareLocationAction } from './hooks/useShareLocationAction';
import { useTimestampAction } from './hooks/useTimestampAction';
import { useVideoMessageAction } from './hooks/useVideoMessageAction';

export type MessageBoxActionsToolbarProps = {
	canSend: boolean;
	variant: 'small' | 'large';
	recording: Recording;
	onRecordingChange: (recording: Recording) => void;
	messageComposerRef: RefObject<HTMLElement | null>;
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
	recording,
	onRecordingChange,
	messageComposerRef,
	rid,
	tmid,
	variant = 'large',
	isEditing = false,
}: MessageBoxActionsToolbarProps) => {
	const { t } = useTranslation();
	const chatContext = useChat();

	if (!chatContext) {
		throw new Error('useChat must be used within a ChatProvider');
	}

	const room = useRoom();

	const isRecording = recording !== undefined;
	const disableBasicActions = !canSend || isRecording || isEditing;

	const audioMessageAction = useAudioMessageAction(disableBasicActions, recording, onRecordingChange);
	const videoMessageAction = useVideoMessageAction(disableBasicActions, recording, onRecordingChange);
	const fileUploadAction = useFileUploadAction(disableBasicActions, messageComposerRef);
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

	const renderAction = ({ id, icon, content, disabled, onClick }: GenericMenuItemProps) => {
		if (!icon) {
			return;
		}

		return <MessageComposerAction key={id} icon={icon} data-qa-id={id} title={content as string} disabled={disabled} onClick={onClick} />;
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
