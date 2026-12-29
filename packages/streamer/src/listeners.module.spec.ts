import { api, ServiceClass } from '@rocket.chat/core-services';

import { ListenersModule } from './listeners.module.js';
import { NotificationsModule } from './notifications.module.js';
import { Streamer } from './streamer.module.js';

jest.mock('@rocket.chat/logger', () => ({
	Logger: jest.fn().mockReturnValue({
		error: jest.fn(),
	}),
}));

class TestStreamer extends Streamer<any> {
	registerPublication(): void {
		// no-op for unit test subclass
	}

	registerMethod(): void {
		// no-op for unit test subclass
	}

	changedPayload(): string {
		return 'payload';
	}
}

class TestService extends ServiceClass {
	protected name = 'test';
}

describe('ListenersModule', () => {
	let notifications: NotificationsModule;
	let service: TestService;

	const fire: TestService['emit'] = (...args) => service.emit(...args);

	beforeEach(() => {
		jest.spyOn(api, 'broadcast').mockResolvedValue();
		notifications = new NotificationsModule(TestStreamer as any, 'self');
		service = new TestService();
		new ListenersModule(service, notifications, { get: () => undefined });
	});

	afterEach(() => {
		jest.restoreAllMocks();
	});

	describe('video conference events', () => {
		it('delivers room.video-conference to this instance only', () => {
			const emit = jest.spyOn(notifications.streamRoom, '_emit');

			fire('room.video-conference', { rid: 'room1', callId: 'call1' });

			expect(emit).toHaveBeenCalledTimes(2);
			expect(emit).toHaveBeenCalledWith('room1/call1', [], undefined, false);
			expect(emit).toHaveBeenCalledWith('room1/videoconf', ['call1'], undefined, false);
		});

		it('delivers video-conference.updated to this instance only', () => {
			const emit = jest.spyOn(notifications.streamVideoConference, '_emit');

			fire('video-conference.updated', { callId: 'call1' });

			expect(emit).toHaveBeenCalledTimes(1);
			expect(emit).toHaveBeenCalledWith('call1/updated', [], undefined, false);
		});

		it('delivers video-conference.reaction to this instance only', () => {
			const emit = jest.spyOn(notifications.streamVideoConference, '_emit');

			fire('video-conference.reaction', { callId: 'call1', uid: 'user1', emoji: '🎉', reactionId: '$reaction' });

			expect(emit).toHaveBeenCalledTimes(1);
			expect(emit).toHaveBeenCalledWith('call1/reaction', [{ uid: 'user1', emoji: '🎉', reactionId: '$reaction' }], undefined, false);
		});

		it('does not relay video conference events to other processes', () => {
			const broadcast = jest.mocked(api.broadcast);

			fire('room.video-conference', { rid: 'room1', callId: 'call1' });
			fire('video-conference.updated', { callId: 'call1' });
			fire('video-conference.reaction', { callId: 'call1', uid: 'user1', emoji: '🎉', reactionId: '$reaction' });

			expect(broadcast).not.toHaveBeenCalled();
		});
	});

	describe('ephemeral messages', () => {
		it('gives each message dispatched in the same millisecond its own id', () => {
			jest.spyOn(Date, 'now').mockReturnValue(1);
			const emit = jest.spyOn(notifications.streamUser, '_emit');

			fire('notify.ephemeralMessage', 'user1', 'room1', { msg: 'Users added' });
			fire('notify.ephemeralMessage', 'user1', 'room1', { msg: 'Members not added' });

			const [first, second] = emit.mock.calls.map(([, [message]]) => message._id);
			expect(first).not.toBe(second);
		});
	});

	describe('stream relay', () => {
		it('delivers relayed stream events from other processes to local subscribers', () => {
			const emit = jest.spyOn(notifications.streamRoom, '_emit');

			fire('stream', { stream: 'notify-room', eventName: 'room1/user-activity', args: ['alice', ['user-typing']], origin: 'other' });

			expect(emit).toHaveBeenCalledWith('room1/user-activity', ['alice', ['user-typing']], undefined, false);
		});

		it('drops relayed stream events this process emitted itself', () => {
			const emit = jest.spyOn(notifications.streamRoom, '_emit');

			fire('stream', { stream: 'notify-room', eventName: 'room1/user-activity', args: [], origin: 'self' });

			expect(emit).not.toHaveBeenCalled();
		});
	});
});
