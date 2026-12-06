import { createDataAPI } from './data';
import { createFakeMessage } from '../../../tests/mocks/data';
import { hasAtLeastOnePermission, hasPermission } from '../authorization';
import { settings } from '../settings';

jest.mock('../SDKClient', () => ({ sdk: { rest: { post: jest.fn() } } }));
jest.mock('../authorization', () => ({ hasAtLeastOnePermission: jest.fn(), hasPermission: jest.fn() }));
jest.mock('../settings', () => ({ settings: { peek: jest.fn() } }));
jest.mock('../user', () => ({ getUserId: () => 'author-id' }));
jest.mock('../../stores', () => ({ Messages: { state: {} }, Rooms: { state: {} }, Subscriptions: { state: {} } }));

const now = new Date('2026-01-01T12:00:00.000Z');

const mockedPeek = jest.mocked(settings.peek);
const mockedHasPermission = jest.mocked(hasPermission);

const givenEditLimit = (minutes: number) => {
	mockedPeek.mockImplementation(((id: string) => {
		if (id === 'Message_AllowEditing') {
			return true;
		}
		if (id === 'Message_AllowEditing_BlockEditInMinutes') {
			return minutes;
		}
		return undefined;
	}) as typeof settings.peek);
};

const ownMessageAged = (ms: number) => createFakeMessage({ ts: new Date(now.getTime() - ms), u: { _id: 'author-id', username: 'author' } });

const minutes = (n: number) => n * 60 * 1000;
const seconds = (n: number) => n * 1000;

describe('canUpdateMessage', () => {
	const { canUpdateMessage } = createDataAPI({ rid: 'room-id', tmid: undefined });

	beforeEach(() => {
		jest.useFakeTimers({ now });
		jest.mocked(hasAtLeastOnePermission).mockReturnValue(false);
		mockedHasPermission.mockReturnValue(false);
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	describe('with an edit time limit of 5 minutes', () => {
		beforeEach(() => givenEditLimit(5));

		it('should allow editing a message younger than the limit', async () => {
			await expect(canUpdateMessage(ownMessageAged(minutes(4) + seconds(59)))).resolves.toBe(true);
		});

		it('should refuse editing a message exactly as old as the limit, as the server does', async () => {
			await expect(canUpdateMessage(ownMessageAged(minutes(5)))).resolves.toBe(false);
		});

		it('should refuse editing a message within the minute after the limit', async () => {
			await expect(canUpdateMessage(ownMessageAged(minutes(5) + seconds(59)))).resolves.toBe(false);
		});

		it('should allow editing an old message with the bypass-time-limit-edit-and-delete permission', async () => {
			mockedHasPermission.mockImplementation((permission) => permission === 'bypass-time-limit-edit-and-delete');

			await expect(canUpdateMessage(ownMessageAged(minutes(60)))).resolves.toBe(true);
		});
	});

	it('should allow editing a message just sent with an edit time limit of 1 minute', async () => {
		givenEditLimit(1);

		await expect(canUpdateMessage(ownMessageAged(seconds(10)))).resolves.toBe(true);
	});

	it('should allow editing an old message when the edit time limit is disabled', async () => {
		givenEditLimit(0);

		await expect(canUpdateMessage(ownMessageAged(minutes(60)))).resolves.toBe(true);
	});
});
