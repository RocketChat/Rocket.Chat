import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IMessage, IUser } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const user = { _id: 'alice', username: 'alice' } as IUser;

const message = (_id: string, overrides: Partial<IMessage> = {}) => ({ _id, rid: 'room', msg: '', ...overrides }) as IMessage;

let stored: Map<string, IMessage>;
let enabledSettings: string[];

const setAsDeletedByIdAndUser = sinon.stub();

let deleteMessage: typeof import('./deleteMessage').deleteMessage;

describe('deleteMessage of a media group', () => {
	before(async () => {
		mock.module('@rocket.chat/apps', { exports: { Apps: { self: undefined }, AppEvents: {} } });
		mock.module('@rocket.chat/core-services', {
			exports: { api: { broadcast: sinon.stub() }, Message: { beforeDelete: sinon.stub() }, ClientSafeError: Error },
		});
		mock.module('../../settings', { exports: { settings: { get: (name: string) => enabledSettings.includes(name) } } });
		mock.module('../authorization/canDeleteMessage', { exports: { canDeleteMessageAsync: sinon.stub() } });
		mock.module('../callbacks', { exports: { callbacks: { run: sinon.stub() } } });
		mock.module('../media/file-upload', { exports: { FileUpload: { getStore: () => ({ deleteById: sinon.stub() }) } } });
		mock.module('../notifyListener', {
			exports: {
				notifyOnRoomChangedById: sinon.stub(),
				notifyOnMessageChange: sinon.stub(),
				notifyOnSubscriptionChangedByRoomIdAndUserIds: sinon.stub(),
			},
		});
		({ deleteMessage } = await import('./deleteMessage'));

		mockModel('Messages', {
			findOneById: async (id: string) => stored.get(id) ?? null,
			removeById: async (id: string) => stored.delete(id),
			findVisibleFilesByMediaGroupIds: (ids: string[]) => {
				const files = [...stored.values()].filter(({ mediaGroupId, t }) => mediaGroupId && ids.includes(mediaGroupId) && t !== 'rm');
				return {
					toArray: async () => files,
					async *[Symbol.asyncIterator]() {
						yield* files;
					},
				};
			},
			setAsDeletedByIdAndUser,
		});
		mockModel('Rooms', { findOneById: sinon.stub().resolves({ _id: 'room' }), decreaseMessageCountById: sinon.stub() });
		mockModel('ReadReceipts', { removeByMessageId: sinon.stub() });
		mockModel('ReadReceiptsArchive', { removeByMessageId: sinon.stub() });
	});

	after(() => mock.restoreAll());

	const store = (...messages: IMessage[]) => {
		stored = new Map(messages.map((record) => [record._id, record]));
	};

	const remaining = () => [...stored.keys()];

	beforeEach(() => {
		enabledSettings = [];
		setAsDeletedByIdAndUser.reset();
	});

	it('should delete the files with the main message', async () => {
		const main = message('main', { msg: 'hi', mediaGroupType: 'album' });
		store(main, message('a', { mediaGroupId: 'main' }), message('b', { mediaGroupId: 'main' }), message('other'));

		await deleteMessage(main, user);

		expect(remaining()).to.deep.equal(['other']);
	});

	it('should leave a single "message removed" notice for the whole group', async () => {
		enabledSettings = ['Message_ShowDeletedStatus'];
		const main = message('main', { mediaGroupType: 'album' });
		store(main, message('a', { mediaGroupId: 'main' }), message('b', { mediaGroupId: 'main' }));

		await deleteMessage(main, user);

		expect(remaining()).to.deep.equal(['main']);
		expect(setAsDeletedByIdAndUser.args.map(([id]) => id)).to.deep.equal(['main']);
	});

	it('should keep the rest of the group when one file is deleted', async () => {
		const file = message('a', { mediaGroupId: 'main' });
		store(message('main', { mediaGroupType: 'album' }), file, message('b', { mediaGroupId: 'main' }));

		await deleteMessage(file, user);

		expect(remaining()).to.deep.equal(['main', 'b']);
	});

	it('should delete a main message without text together with its last file', async () => {
		const file = message('a', { mediaGroupId: 'main' });
		store(message('main', { mediaGroupType: 'album' }), file);

		await deleteMessage(file, user);

		expect(remaining()).to.deep.equal([]);
	});

	(
		[
			['a text', { msg: 'hi' }],
			['replies', { tcount: 1 }],
			['an encrypted text', { t: 'e2e' }],
		] as const
	).forEach(([name, overrides]) => {
		it(`should keep a main message with ${name} when its last file is deleted`, async () => {
			const file = message('a', { mediaGroupId: 'main' });
			store(message('main', { mediaGroupType: 'album', ...overrides }), file);

			await deleteMessage(file, user);

			expect(remaining()).to.deep.equal(['main']);
		});
	});
});
