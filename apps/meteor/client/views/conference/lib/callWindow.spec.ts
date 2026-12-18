import { BroadcastChannel } from 'node:worker_threads';

import type { IRocketChatDesktop, IVideoCallWindow } from '@rocket.chat/desktop-api';

import { closeCallWindow, onCallHolder, tellCallHolder } from './callWindow';
import { closeRefusedStore } from './closeRefusedStore';

jest.mock('./closeRefusedStore', () => ({ closeRefusedStore: { refuse: jest.fn() } }));

Object.assign(window, { BroadcastChannel });

const bridge = () => ({ close: jest.fn(), openInMainWindow: jest.fn(), requestScreenSharing: jest.fn() }) satisfies IVideoCallWindow;

describe('closeCallWindow', () => {
	let windowClose: jest.SpyInstance;

	beforeEach(() => {
		jest.useFakeTimers();
		windowClose = jest.spyOn(window, 'close').mockImplementation(() => undefined);
		jest.mocked(closeRefusedStore.refuse).mockClear();
	});

	afterEach(() => {
		jest.useRealTimers();
		windowClose.mockRestore();
		delete window.RocketChatDesktop;
		delete window.videoCallWindow;
	});

	it('closes the desktop app 4.18+ call window through RocketChatDesktop.videoCall', () => {
		const videoCall = bridge();
		window.RocketChatDesktop = { videoCall } as unknown as IRocketChatDesktop;

		closeCallWindow();
		jest.runAllTimers();

		expect(videoCall.close).toHaveBeenCalledTimes(1);
		expect(windowClose).not.toHaveBeenCalled();
		expect(closeRefusedStore.refuse).not.toHaveBeenCalled();
	});

	it('closes an older desktop app call window through videoCallWindow', () => {
		const videoCallWindow = bridge();
		window.videoCallWindow = videoCallWindow;

		closeCallWindow();
		jest.runAllTimers();

		expect(videoCallWindow.close).toHaveBeenCalledTimes(1);
		expect(windowClose).not.toHaveBeenCalled();
		expect(closeRefusedStore.refuse).not.toHaveBeenCalled();
	});

	// It used to go on to the workspace's home, which loaded the whole application in a call window.
	it('closes a browser window itself, and stays where it is if the browser refuses', () => {
		const { href } = window.location;

		closeCallWindow();

		expect(windowClose).toHaveBeenCalledTimes(1);
		expect(closeRefusedStore.refuse).not.toHaveBeenCalled();

		jest.runAllTimers();

		expect(closeRefusedStore.refuse).toHaveBeenCalledTimes(1);
		expect(window.location.href).toBe(href);
	});
});

describe('where a call is held', () => {
	it('reaches the windows listening for it', async () => {
		const heard = jest.fn();
		let stop: () => void = () => undefined;
		const told = new Promise<void>((resolve) => {
			stop = onCallHolder((holder) => {
				heard(holder);
				resolve();
			});
		});

		// Anything else on the channel is not about a call.
		const stranger = new BroadcastChannel('rocketchat-conference-holder');
		stranger.postMessage({ callId: 'the-call' });
		stranger.close();

		tellCallHolder('the-call', true);
		await told;
		stop();

		expect(heard).toHaveBeenCalledTimes(1);
		expect(heard).toHaveBeenCalledWith({ callId: 'the-call', elsewhere: true });
	});
});
