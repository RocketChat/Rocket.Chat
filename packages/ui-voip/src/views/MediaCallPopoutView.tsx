import { Box, ButtonGroup, Stack } from '@rocket.chat/fuselage';
import { useResizeObserver } from '@rocket.chat/fuselage-hooks';
import { ActionButton, ToggleButton } from '@rocket.chat/ui-media';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { Timer, EncryptedCallTag, DevicePicker, useShouldWrapCards, ActionStrip, VideoCallButton } from '../components';
import EscalatedCallPrompt from './EscalatedCallPrompt';
import MediaCallCardList from './MediaCallCardList';
import { useFullscreenToggle } from './useFullscreenToggle';
import { useMediaCallView } from '../context/MediaCallViewContext';
import AppActions from '../experimental/AppActionButtons/components/AppActions';
import { useVisibleAppActions } from '../experimental/AppActionButtons/hooks/useVisibleAppActions';
import { isInternalPeer } from '../utils/isInternalPeer';

export type MediaCallPopoutViewProps = {
	user: {
		displayName: string;
		avatarUrl: string;
	};
	onClickClosePopout: () => void;
};

const MediaCallPopoutView = ({ user, onClickClosePopout }: MediaCallPopoutViewProps) => {
	const { t } = useTranslation();

	const { fullscreen, enabled: fullscreenEnabled, toggleFullscreen: onClickFullscreen } = useFullscreenToggle();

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
		onRequestVideoCall,
		streams: { localScreen },
	} = useMediaCallView();

	const { muted, held, peerInfo, connectionState, startedAt, escalated, supportedFeatures, hasAlternateCall, canCompleteTransfer } =
		sessionState;

	const { ref, borderBoxSize } = useResizeObserver<HTMLDivElement>();

	const shouldWrapCards = useShouldWrapCards(false, borderBoxSize?.blockSize || 0);

	const connecting = connectionState === 'CONNECTING';
	const reconnecting = connectionState === 'RECONNECTING';

	const appActions = useVisibleAppActions();

	const showAppActions = appActions.length > 0;

	const escalationAvailable = supportedFeatures.includes('conference-escalation');
	const muteAvailable = supportedFeatures.includes('mute');
	const devicePickerAvailable = supportedFeatures.includes('device-picker');

	const showHeaderActions = escalationAvailable && !escalated;

	if (!peerInfo || !isInternalPeer(peerInfo)) {
		return null;
	}

	return (
		<Box
			is='main'
			aria-label={t('Voice_call')}
			id='outer-element'
			width='full'
			height='full'
			backgroundColor='surface-tint'
			overflow='hidden'
			display='flex'
			flexDirection='column'
			ref={ref}
		>
			{showAppActions && <ActionStrip leftSlot={<AppActions actions={appActions} />} />}
			{showHeaderActions ? <ActionStrip rightSlot={<VideoCallButton onClick={onRequestVideoCall} />} /> : null}
			{escalationAvailable && escalated ? <EscalatedCallPrompt /> : <MediaCallCardList user={user} shouldWrapCards={shouldWrapCards} />}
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
						<ActionButton label={t('Return_to_main_window')} icon='arrow-from-cross-box' onClick={onClickClosePopout} />
						{fullscreenEnabled && (
							<ToggleButton
								label={t('Fullscreen')}
								titles={[t('Fullscreen'), t('Exit_fullscreen')]}
								icons={['arrow-expand', 'arrow-collapse']}
								pressed={fullscreen}
								onToggle={onClickFullscreen}
								danger={false}
							/>
						)}
						{devicePickerAvailable && <DevicePicker secondary />}
					</ButtonGroup>
				}
			>
				{muteAvailable && (
					<ToggleButton label={t('Mute')} icons={['mic', 'mic-off']} titles={[t('Mute'), t('Unmute')]} pressed={muted} onToggle={onMute} />
				)}
				{allowedFeatures.includes('hold') && (
					<ToggleButton
						label={t('Hold')}
						icons={['pause-shape-unfilled', 'pause-shape-unfilled']}
						titles={[t('Hold'), t('Resume')]}
						pressed={held}
						onToggle={onHold}
					/>
				)}
				{allowedFeatures.includes('screen-share') && (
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
				{allowedFeatures.includes('transfer') && (
					<ActionButton disabled={connecting || reconnecting} label={t('Forward')} icon='arrow-forward' onClick={onForward} />
				)}
				<ActionButton label={t('Voice_call__user__hangup', { user: peerInfo.displayName })} icon='phone-off' danger onClick={onEndCall} />
			</ActionStrip>
		</Box>
	);
};

export default memo(MediaCallPopoutView);
