import { Box, ButtonGroup, Stack } from '@rocket.chat/fuselage';
import { ActionButton, ToggleButton } from '@rocket.chat/ui-media';
import { memo, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import {
	Timer,
	EncryptedCallTag,
	DevicePicker,
	useShouldWrapCards,
	CARD_LIST_SECTION_MAX_HEIGHT,
	ActionStrip,
	ActionToggleChat,
	VideoCallButton,
} from '../../components';
import { useMediaCallInstance } from '../../context/MediaCallInstanceContext';
import { useMediaCallView } from '../../context/MediaCallViewContext';
import useRegisterView from '../../context/useRegisterView';
import AppActions from '../../experimental/AppActionButtons/components/AppActions';
import { useVisibleAppActions } from '../../experimental/AppActionButtons/hooks/useVisibleAppActions';
import { isInternalPeer } from '../../utils/isInternalPeer';
import EscalatedCallPrompt from '../EscalatedCallPrompt';
import MediaCallCardList from '../MediaCallCardList';
import PopoutDockPrompt from '../PopoutDockPrompt';

export type MediaCallRoomSectionProps = {
	showChat: boolean;
	onToggleChat: () => void;
	user: {
		displayName: string;
		avatarUrl: string;
	};
	containerHeight: number;
};

const getSplitStyles = (showChat?: boolean) => {
	if (showChat) {
		return {
			maxHeight: `${CARD_LIST_SECTION_MAX_HEIGHT}vh`,
		};
	}
	return {
		height: '100%',
		// This is a workaround to match the border height with the sidebar footer
		// The sidebar footer uses a divider instead of a border, so it's 1px taller than it should be.
		paddingBlockEnd: '1px',
	};
};

const MediaCallRoomSection = ({ showChat, onToggleChat, user, containerHeight }: MediaCallRoomSectionProps) => {
	const { t } = useTranslation();

	const {
		sessionState,
		allowedFeatures,
		onMute,
		onHold,
		onForward,
		onSwapCalls,
		onCompleteTransfer,
		onEndCall,
		onToggleScreenSharing,
		onOpenPopout,
		onClosePopout,
		onRequestVideoCall,
		streams: { localScreen },
	} = useMediaCallView();
	const { currentViews } = useMediaCallInstance();

	const isPopout = currentViews.has('popout');

	const { muted, held, peerInfo, connectionState, startedAt, escalated, supportedFeatures, hasAlternateCall, canCompleteTransfer } =
		sessionState;

	const shouldWrapCards = useShouldWrapCards(showChat, containerHeight);

	const connecting = connectionState === 'CONNECTING';
	const reconnecting = connectionState === 'RECONNECTING';

	const escalationAvailable = supportedFeatures.includes('conference-escalation');
	const muteAvailable = supportedFeatures.includes('mute');
	const devicePickerAvailable = supportedFeatures.includes('device-picker');

	useRegisterView('room');

	const screenShareAvailable = allowedFeatures.includes('screen-share');
	const holdAvailable = allowedFeatures.includes('hold');
	const transferAvailable = allowedFeatures.includes('transfer');
	const appActions = useVisibleAppActions();

	const showAppActions = appActions.length > 0;

	const content = useMemo(() => {
		if (isPopout) {
			return <PopoutDockPrompt onClosePopout={onClosePopout} />;
		}

		if (escalationAvailable && escalated) {
			return <EscalatedCallPrompt />;
		}

		return <MediaCallCardList user={user} shouldWrapCards={shouldWrapCards} />;
	}, [isPopout, escalationAvailable, escalated, user, shouldWrapCards, onClosePopout]);

	const showHeaderActions = escalationAvailable && !escalated;

	if (!peerInfo || !isInternalPeer(peerInfo)) {
		return null;
	}

	return (
		<Box
			id='outer-element'
			width='full'
			backgroundColor='surface-tint'
			overflow='hidden'
			display='flex'
			flexDirection='column'
			is='section'
			aria-label={t('Voice_call')}
			{...getSplitStyles(showChat)}
		>
			{showAppActions && <ActionStrip leftSlot={<AppActions actions={appActions} />} />}
			{showHeaderActions ? <ActionStrip rightSlot={<VideoCallButton onClick={onRequestVideoCall} />} /> : null}

			{content}

			<ActionStrip
				leftSlot={
					<Box color='default' paddingInlineStart='x16'>
						<Stack direction='row' align='center' gap='x16'>
							<Timer startAt={startedAt} />
							<EncryptedCallTag />
						</Stack>
					</Box>
				}
				rightSlot={
					<ButtonGroup>
						<ActionToggleChat pressed={showChat} onClick={onToggleChat} />
						<ToggleButton
							label={t('Open_in_new_window')}
							titles={[t('Open_in_new_window'), t('Return_to_main_window')]}
							icons={['arrow-to-square-box', 'arrow-from-cross-box']}
							pressed={isPopout}
							onToggle={isPopout ? onClosePopout : onOpenPopout}
							danger={false}
						/>
						{devicePickerAvailable && <DevicePicker secondary />}
					</ButtonGroup>
				}
			>
				{muteAvailable && (
					<ToggleButton label={t('Mute')} icons={['mic', 'mic-off']} titles={[t('Mute'), t('Unmute')]} pressed={muted} onToggle={onMute} />
				)}
				{holdAvailable && (
					<ToggleButton
						label={t('Hold')}
						icons={['pause-shape-unfilled', 'pause-shape-unfilled']}
						titles={[t('Hold'), t('Resume')]}
						pressed={held}
						onToggle={onHold}
					/>
				)}
				{screenShareAvailable && (
					<ToggleButton
						label={t('Share_screen')}
						icons={['desktop-arrow-up', 'desktop-cross']}
						titles={[t('Share_screen'), t('Stop_sharing_screen')]}
						pressed={localScreen?.active ?? false}
						onToggle={onToggleScreenSharing}
					/>
				)}
				{hasAlternateCall && (
					<ActionButton disabled={connecting || reconnecting} label={t('Switch_call')} icon='arrow-loop' onClick={onSwapCalls} />
				)}
				{canCompleteTransfer && (
					<ActionButton disabled={connecting || reconnecting} label={t('Complete_transfer')} icon='check' onClick={onCompleteTransfer} />
				)}
				{transferAvailable && (
					<ActionButton disabled={connecting || reconnecting} label={t('Forward')} icon='arrow-forward' onClick={onForward} />
				)}
				<ActionButton label={t('Voice_call__user__hangup', { user: peerInfo.displayName })} icon='phone-off' danger onClick={onEndCall} />
			</ActionStrip>
		</Box>
	);
};

export default memo(MediaCallRoomSection);
