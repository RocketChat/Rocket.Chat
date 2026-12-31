import { mockAppRoot } from '@rocket.chat/mock-providers';
import { renderHook } from '@testing-library/react';

import { useAudioMessageAction } from './useAudioMessageAction';

jest.mock('../../../../../../lib/AudioRecorder', () => ({
	AudioRecorder: jest.fn().mockImplementation(() => ({
		isSupported: () => true,
	})),
}));

jest.mock('../../hooks/useMediaPermissions', () => ({
	useMediaPermissions: () => [false, jest.fn()],
}));

const setup = (whiteList: string, blackList = '') =>
	renderHook(() => useAudioMessageAction(false, false), {
		wrapper: mockAppRoot()
			.withSetting('FileUpload_Enabled', true)
			.withSetting('Message_AudioRecorderEnabled', true)
			.withSetting('FileUpload_MediaTypeWhiteList', whiteList)
			.withSetting('FileUpload_MediaTypeBlackList', blackList)
			.build(),
	});

it('enables the audio message action when the whitelist allows audio/mpeg, which is what the recorder actually produces', () => {
	const { result } = setup('audio/mpeg');
	expect(result.current.disabled).toBe(false);
});

it('enables the audio message action when the legacy audio/mp3 value is whitelisted', () => {
	const { result } = setup('audio/mp3');
	expect(result.current.disabled).toBe(false);
});

it('disables the audio message action when neither audio/mpeg nor audio/* is whitelisted', () => {
	const { result } = setup('image/png');
	expect(result.current.disabled).toBe(true);
});

it.each(['audio/mpeg', 'audio/mp3', 'audio/*'])('disables the action when %s is blacklisted', (mimeType) => {
	const { result } = setup('', mimeType);
	expect(result.current.disabled).toBe(true);
});

it('does not enable the action for a MIME type with an audio/mpeg prefix', () => {
	const { result } = setup('audio/mpegurl');
	expect(result.current.disabled).toBe(true);
});

it('does not block the action for a MIME type with an audio/mpeg prefix', () => {
	const { result } = setup('', 'audio/mpegurl');
	expect(result.current.disabled).toBe(false);
});

it('matches a complete whitelist entry surrounded by whitespace', () => {
	const { result } = setup('image/png, audio/mpeg , audio/mpegurl');
	expect(result.current.disabled).toBe(false);
});

it('matches a complete blacklist entry surrounded by whitespace', () => {
	const { result } = setup('', 'image/png, audio/* , audio/mpegurl');
	expect(result.current.disabled).toBe(true);
});

it('does not enable recording for an uppercase whitelist entry', () => {
	const { result } = setup('AUDIO/MPEG');
	expect(result.current.disabled).toBe(true);
});

it('does not block recording for an uppercase blacklist entry', () => {
	const { result } = setup('', 'AUDIO/*');
	expect(result.current.disabled).toBe(false);
});

it('allows recording with an unrestricted wildcard whitelist', () => {
	const { result } = setup('*');
	expect(result.current.disabled).toBe(false);
});

it('honors the blacklist even with an unrestricted wildcard whitelist', () => {
	const { result } = setup('*', 'audio/mpeg');
	expect(result.current.disabled).toBe(true);
});
