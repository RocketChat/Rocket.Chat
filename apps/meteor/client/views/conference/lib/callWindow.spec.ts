import type { IRocketChatDesktop, IVideoCallWindow } from '@rocket.chat/desktop-api';

import { closeCallWindow, conferenceWindowName } from './callWindow';

// A hash, because that is the one navigation the test DOM performs: it shows where the fallback went.
jest.mock('../../../lib/absoluteUrl', () => ({ _relativeToSiteRootUrl: (path: string) => `#${path}` }));

const bridge = () => ({ close: jest.fn(), openInMainWindow: jest.fn(), requestScreenSharing: jest.fn() }) satisfies IVideoCallWindow;

describe('closeCallWindow', () => {
	let windowClose: jest.SpyInstance;

	beforeEach(() => {
		jest.useFakeTimers();
		windowClose = jest.spyOn(window, 'close').mockImplementation(() => undefined);
		window.location.hash = '';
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
		expect(window.location.hash).toBe('');
	});

	it('closes an older desktop app call window through videoCallWindow', () => {
		const videoCallWindow = bridge();
		window.videoCallWindow = videoCallWindow;

		closeCallWindow();
		jest.runAllTimers();

		expect(videoCallWindow.close).toHaveBeenCalledTimes(1);
		expect(windowClose).not.toHaveBeenCalled();
		expect(window.location.hash).toBe('');
	});

	it('closes a browser window itself, and leaves the call for home if the browser refuses', () => {
		closeCallWindow();

		expect(windowClose).toHaveBeenCalledTimes(1);
		expect(window.location.hash).toBe('');

		jest.runAllTimers();

		expect(window.location.hash).toBe('#/home');
	});
});

describe('conferenceWindowName', () => {
	it('names a window after its call', () => {
		expect(conferenceWindowName('call-1')).toBe('rocketchat-conference-call-1');
	});

	// A call about to be started has no id, and two rooms' preflights are two windows.
	it('names the window of a call about to be started after its room', () => {
		expect(conferenceWindowName('new', 'room-1')).toBe('rocketchat-conference-new-room-1');
		expect(conferenceWindowName('new', 'room-2')).not.toBe(conferenceWindowName('new', 'room-1'));
	});
});
