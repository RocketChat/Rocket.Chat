import { sdk } from './SDKClient';
import { USER_ACTIVITIES, UserAction } from './UserAction';

jest.mock('../stores', () => ({}));
jest.mock('./SDKClient', () => ({ sdk: { publish: jest.fn() } }));
jest.mock('./settings', () => ({ settings: { peek: () => false } }));
jest.mock('./user', () => ({ getUser: () => ({ username: 'alice' }) }));

const { USER_TYPING } = USER_ACTIVITIES;

beforeEach(() => {
	jest.useFakeTimers();
});

afterEach(() => {
	jest.runAllTimers();
	jest.useRealTimers();
	jest.clearAllMocks();
});

it.each([
	{ rid: 'other', extras: {} },
	{ rid: 'room', extras: { tmid: 'thread' } },
])('clears typing in the original room when typing starts in $rid with $extras', ({ rid, extras }) => {
	UserAction.start('room', USER_TYPING);
	jest.advanceTimersByTime(500);
	jest.clearAllMocks();

	UserAction.stop('room', USER_TYPING, {});
	UserAction.start(rid, USER_TYPING, extras);
	jest.advanceTimersByTime(500);

	expect(sdk.publish).toHaveBeenCalledWith('notify-room', ['room/user-activity', 'alice', [], {}]);
	expect(sdk.publish).toHaveBeenCalledWith('notify-room', [`${rid}/user-activity`, 'alice', [USER_TYPING], extras]);
});

it('publishes only the latest activity within one conversation', () => {
	UserAction.start('room', USER_TYPING);
	jest.advanceTimersByTime(250);
	UserAction.stop('room', USER_TYPING, {});
	jest.advanceTimersByTime(500);

	expect(sdk.publish).toHaveBeenCalledTimes(1);
	expect(sdk.publish).toHaveBeenCalledWith('notify-room', ['room/user-activity', 'alice', [], {}]);
});
