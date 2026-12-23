import { activityDisplayName, remoteOccupantRecord } from './activityDisplayName.js';

describe('activityDisplayName', () => {
	it('is the username, or the name where the workspace shows real names (R3)', () => {
		const bob = { username: 'bob@b.example', name: 'Bob' };

		expect(activityDisplayName(bob, false)).toBe('bob@b.example');
		expect(activityDisplayName(bob, true)).toBe('Bob');
	});

	it('falls back to the username for a user without a name (R3)', () => {
		expect(activityDisplayName({ username: 'bob@b.example' }, true)).toBe('bob@b.example');
		expect(activityDisplayName({ username: 'bob@b.example', name: '' }, true)).toBe('bob@b.example');
	});
});

describe('remoteOccupantRecord', () => {
	it('names an occupant with no record as remote-muc R6 would (R10)', () => {
		const disclosed = remoteOccupantRecord({ roomJid: 'team@conference.b.example', nick: 'Ally', fromJid: 'Ally@B.example' });
		const undisclosed = remoteOccupantRecord({ roomJid: 'Team@Conference.B.example', nick: 'Ally' });

		expect(disclosed).toEqual({ username: 'ally@b.example', name: 'Ally' });
		expect(undisclosed).toEqual({ username: 'Ally#team@conference.b.example', name: 'Ally' });
		expect(activityDisplayName(disclosed, true)).toBe('Ally');
		expect(activityDisplayName(disclosed, false)).toBe('ally@b.example');
		expect(activityDisplayName(undisclosed, false)).toBe('Ally#team@conference.b.example');
	});
});
