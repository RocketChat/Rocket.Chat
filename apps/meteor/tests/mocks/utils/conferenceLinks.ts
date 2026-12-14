import type { IVideoConferenceRoom } from '@rocket.chat/core-typings';

export const conferenceLinkCreator = { _id: 'creator', username: 'creator.user', name: 'Creator User' };

export const createFakeConferenceLink = (overrides: Partial<IVideoConferenceRoom> = {}): IVideoConferenceRoom => ({
	_id: 'link1',
	rid: 'room1',
	title: 'Weekly sync',
	url: 'weekly-sync',
	providerName: 'livekit',
	createdBy: conferenceLinkCreator,
	createdAt: new Date('2026-01-01T00:00:00.000Z'),
	_updatedAt: new Date('2026-01-02T00:00:00.000Z'),
	...overrides,
});

/** What the database driver throws when a unique index already holds the value. */
export const createDuplicateKeyError = (): Error => Object.assign(new Error('E11000 duplicate key error'), { code: 11000 });
