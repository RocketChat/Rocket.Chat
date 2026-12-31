import type { IMessage, IRoom } from '@rocket.chat/core-typings';
import { ButtonGroup, Button, PopoverSurface, PositionAnimated, Stack } from '@rocket.chat/fuselage';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import type { AllHTMLAttributes, RefObject } from 'react';
import { useRef, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { UserAction, USER_ACTIVITIES } from '../../../lib/UserAction';
import { VideoRecorder, useVideoRecorderCameraStarted } from '../../../lib/videoRecorder';
import { useChat } from '../../room/contexts/ChatContext';
import VideoRecorderFrame from '../layout/VideoRecorderFrame';
import VideoRecorderPanel from '../layout/VideoRecorderPanel';

export type VideoMessageRecorderProps = {
	rid: IRoom['_id'];
	tmid?: IMessage['_id'];
	reference: RefObject<HTMLElement | null>;
} & Omit<AllHTMLAttributes<HTMLDivElement>, 'is'>;

const getVideoRecordingExtension = () => {
	const supported = VideoRecorder.getSupportedMimeTypes();
	if (supported.match(/video\/webm/)) {
		return 'webm';
	}
	return 'mp4';
};

const VideoMessageRecorder = ({ rid, tmid, reference }: VideoMessageRecorderProps) => {
	const { t } = useTranslation();
	const videoRef = useRef<HTMLVideoElement>(null);
	const dispatchToastMessage = useToastMessageDispatch();

	const [time, setTime] = useState<string | undefined>('00:00');
	const [recordingState, setRecordingState] = useState<'idle' | 'loading' | 'recording'>('idle');
	const [recordingInterval, setRecordingInterval] = useState<ReturnType<typeof setInterval> | null>(null);
	const isRecording = recordingState === 'recording';
	const cameraStarted = useVideoRecorderCameraStarted();
	const sendButtonDisabled = !(cameraStarted && !isRecording);

	const chat = useChat();

	const stopVideoRecording = async (rid: IRoom['_id'], tmid?: IMessage['_id']) => {
		if (recordingInterval) {
			clearInterval(recordingInterval);
		}
		setRecordingInterval(null);
		VideoRecorder.stopRecording();
		UserAction.stop(rid, USER_ACTIVITIES.USER_RECORDING, { tmid });
		setRecordingState('idle');
	};

	const handleRecord = async () => {
		if (recordingState === 'recording') {
			stopVideoRecording(rid, tmid);
		} else {
			VideoRecorder.record();
			setRecordingState('recording');
			UserAction.performContinuously(rid, USER_ACTIVITIES.USER_RECORDING, { tmid });
			setTime('00:00');
			const startTime = new Date();
			setRecordingInterval(
				setInterval(() => {
					const now = new Date();
					const distance = (now.getTime() - startTime.getTime()) / 1000;
					const minutes = Math.floor(distance / 60);
					const seconds = Math.floor(distance % 60);
					setTime(`${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`);
				}, 1000),
			);
		}
	};

	const handleSendRecord = async () => {
		const cb = async (blob: Blob) => {
			const fileName = `${t('Video_record')}.${getVideoRecordingExtension()}`;
			const file = new File([blob], fileName, { type: VideoRecorder.getSupportedMimeTypes().split(';')[0] });
			await chat?.flows.uploadFiles({ files: [file] });
		};

		VideoRecorder.stop(cb);
		chat?.composer?.setRecordingVideo(false);
		setTime(undefined);
		stopVideoRecording(rid, tmid);
	};

	const handleCancel = useStableCallback(() => {
		VideoRecorder.stop();
		chat?.composer?.setRecordingVideo(false);
		setTime(undefined);
		stopVideoRecording(rid, tmid);
	});

	useEffect(() => {
		if (!VideoRecorder.getSupportedMimeTypes()) {
			return dispatchToastMessage({ type: 'error', message: t('Browser_does_not_support_recording_video') });
		}

		VideoRecorder.start(videoRef.current ?? undefined, (success) => (!success ? handleCancel() : undefined));

		return () => {
			VideoRecorder.stop();
		};
	}, [dispatchToastMessage, handleCancel, t]);

	return (
		<PositionAnimated visible='visible' anchor={reference} placement='top-end'>
			<PopoverSurface role='dialog' aria-label={t('Video_record')} elevation='2' flush>
				<VideoRecorderPanel>
					<VideoRecorderFrame>
						<video muted autoPlay playsInline ref={videoRef} width={320} height={240} />
					</VideoRecorderFrame>
					<Stack direction='row' justify='space-between'>
						<Button
							aria-label={isRecording ? t('Stop_Recording') : t('Record')}
							size='small'
							icon={isRecording ? 'stop-unfilled' : 'rec'}
							onClick={handleRecord}
						>
							{time}
						</Button>
						<ButtonGroup>
							<Button size='small' onClick={handleCancel}>
								{t('Cancel')}
							</Button>
							<Button variant='primary' size='small' disabled={sendButtonDisabled} onClick={handleSendRecord}>
								{t('Send')}
							</Button>
						</ButtonGroup>
					</Stack>
				</VideoRecorderPanel>
			</PopoverSurface>
		</PositionAnimated>
	);
};

export default VideoMessageRecorder;
