import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IMessage } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const message = {
	_id: 'message-id',
	rid: 'room-id',
	msg: 'Build passed',
	ts: new Date(),
	u: { _id: 'user-id', username: 'alice' },
} as IMessage;

describe('pinMessage', () => {
	const findMessage = sinon.stub();
	const saveSystemMessage = sinon.stub();
	let pinMessage: typeof import('./pinMessage').pinMessage;

	before(async () => {
		mock.module('@rocket.chat/apps', { exports: { Apps: {}, AppEvents: {} } });
		mock.module('@rocket.chat/core-services', {
			exports: {
				Message: { beforeSave: async ({ message }: { message: IMessage }) => message, saveSystemMessage },
				ClientSafeError: Error,
			},
		});
		mock.module('../../../settings', { exports: { settings: { get: () => true } } });
		mock.module('../../authorization', { exports: { canAccessRoomAsync: async () => true, roomAccessAttributes: {} } });
		mock.module('../../authorization/hasPermission', { exports: { hasPermissionAsync: async () => true } });
		mock.module('../../messages/isTheLastMessage', { exports: { isTheLastMessage: () => false } });
		mock.module('../../notifyListener', { exports: { notifyOnRoomChangedById: sinon.stub(), notifyOnMessageChange: sinon.stub() } });
		mock.module('../../utils/getUserAvatarURL', { exports: { getUserAvatarURL: (username: string) => `/avatar/${username}` } });
		mockModel('Messages', { findOneById: findMessage, setPinnedByIdAndUserId: sinon.stub() });
		mockModel('Rooms', { findOneById: async () => ({ _id: 'room-id' }) });
		mockModel('Users', { findOneById: async () => ({ _id: 'pinner-id', username: 'bob' }) });
		({ pinMessage } = await import('./pinMessage'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		findMessage.reset();
		saveSystemMessage.reset();
	});

	const pinnedAttachment = async (fields: Partial<IMessage> = {}) => {
		findMessage.resolves({ ...message, ...fields });
		await pinMessage(message, 'pinner-id');
		return saveSystemMessage.firstCall.args[4].attachments[0];
	};

	it('should show the user as the author of the pinned message', async () => {
		expect(await pinnedAttachment()).to.include({ author_name: 'alice', author_icon: '/avatar/alice' });
	});

	it('should show the alias and the custom avatar of the message as the author of the pinned message', async () => {
		const attachment = await pinnedAttachment({ alias: 'Build Bot', avatar: 'https://ci.example/logo.png' });

		expect(attachment).to.include({ author_name: 'Build Bot', author_icon: 'https://ci.example/logo.png' });
	});
});
