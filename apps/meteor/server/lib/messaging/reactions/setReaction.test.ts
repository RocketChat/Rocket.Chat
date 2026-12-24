import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const emojiList: Record<string, any> = {};
const modelsMock = {
	EmojiCustom: {
		countByNameOrAlias: sinon.stub(),
	},
	Users: {
		findOneById: sinon.stub(),
	},
	Messages: {
		findOneById: sinon.stub(),
		addReaction: sinon.stub(),
		removeReaction: sinon.stub(),
	},
	Rooms: {
		findOneById: sinon.stub(),
		addReactionInLastMessage: sinon.stub(),
		removeReactionInLastMessage: sinon.stub(),
	},
};
const canAccessRoomAsyncMock = sinon.stub();
const isTheLastMessageMock = sinon.stub();
const notifyOnMessageChangeMock = sinon.stub();
const hasPermissionAsyncMock = sinon.stub();
const i18nMock = { t: sinon.stub() };
const callbacksRunMock = sinon.stub();

let removeUserReaction: any;
let executeSetReaction: any;
let setReaction: any;

describe('Reactions', () => {
	before(async () => {
		mock.module('@rocket.chat/core-services', { exports: { Message: { beforeReacted: sinon.stub() }, ClientSafeError } });
		mock.module('../../callbacks', { exports: { callbacks: { run: callbacksRunMock } } });
		mock.module('../../i18n', { exports: { i18n: i18nMock } });
		mock.module('../../authorization', { exports: { canAccessRoomAsync: canAccessRoomAsyncMock } });
		mock.module('../../authorization/hasPermission', { exports: { hasPermissionAsync: hasPermissionAsyncMock } });
		mock.module('../emoji', { exports: { emoji: { list: emojiList } } });
		mock.module('../../messages/isTheLastMessage', { exports: { isTheLastMessage: isTheLastMessageMock } });
		mock.module('../../notifyListener', {
			exports: {
				notifyOnMessageChange: notifyOnMessageChangeMock,
			},
		});
		({ removeUserReaction, executeSetReaction, setReaction } = await import('./setReaction'));
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('EmojiCustom', modelsMock.EmojiCustom);
		mockModel('Users', modelsMock.Users);
		mockModel('Messages', modelsMock.Messages);
		mockModel('Rooms', modelsMock.Rooms);
	});

	describe('removeUserReaction', () => {
		it('should return the message unmodified when no reactions exist', () => {
			const message = {};

			const result = removeUserReaction(message as any, 'test', 'test');
			expect(result).to.equal(message);
		});
		it('should remove the reaction from a message', () => {
			const message = {
				reactions: {
					test: {
						usernames: ['test', 'test2'],
					},
				},
			};

			const result = removeUserReaction(message as any, 'test', 'test');
			expect(result.reactions.test.usernames).to.not.include('test');
			expect(result.reactions.test.usernames).to.include('test2');
		});
		it('should remove the reaction from a message when the user is the last one on the array', () => {
			const message = {
				reactions: {
					test: {
						usernames: ['test'],
					},
				},
			};

			const result = removeUserReaction(message as any, 'test', 'test');
			expect(result.reactions.test).to.be.undefined;
		});
		it('should remove username only from the reaction thats passed in', () => {
			const message = {
				reactions: {
					test: {
						usernames: ['test', 'test2'],
					},
					other: {
						usernames: ['test', 'test2'],
					},
				},
			};

			const result = removeUserReaction(message as any, 'test', 'test');
			expect(result.reactions.test.usernames).to.not.include('test');
			expect(result.reactions.test.usernames).to.include('test2');
			expect(result.reactions.other.usernames).to.include('test');
			expect(result.reactions.other.usernames).to.include('test2');
		});
		it('should do nothing if username is not in the reaction', () => {
			const message = {
				reactions: {
					test: {
						usernames: ['test', 'test2'],
					},
				},
			};

			const result = removeUserReaction(message as any, 'test', 'test3');
			expect(result.reactions.test.usernames).to.not.include('test3');
			expect(result.reactions.test.usernames).to.include('test');
			expect(result.reactions.test.usernames).to.include('test2');
		});
	});
	describe('executeSetReaction', () => {
		beforeEach(() => {
			modelsMock.EmojiCustom.countByNameOrAlias.reset();
		});
		it('should throw an error if reaction is not on emoji list', async () => {
			modelsMock.EmojiCustom.countByNameOrAlias.resolves(0);
			await expect(executeSetReaction('test', 'test', 'test')).to.be.rejectedWith('error-not-allowed');
		});
		it('should fail if user does not exist', async () => {
			modelsMock.EmojiCustom.countByNameOrAlias.resolves(1);
			await expect(executeSetReaction('test', 'test', 'test')).to.be.rejectedWith('error-invalid-user');
		});
		it('should fail if message does not exist', async () => {
			modelsMock.EmojiCustom.countByNameOrAlias.resolves(1);
			modelsMock.Users.findOneById.resolves({ username: 'test' });
			await expect(executeSetReaction('test', 'test', 'test')).to.be.rejectedWith('error-not-allowed');
		});
		it('should return nothing if user already reacted and its trying to react again', async () => {
			modelsMock.EmojiCustom.countByNameOrAlias.resolves(1);
			modelsMock.Users.findOneById.resolves({ username: 'test' });
			modelsMock.Messages.findOneById.resolves({ reactions: { ':test:': { usernames: ['test'] } } });
			expect(await executeSetReaction('test', 'test', 'test', true)).to.be.undefined;
		});
		it('should return nothing if user hasnt reacted and its trying to unreact', async () => {
			modelsMock.EmojiCustom.countByNameOrAlias.resolves(1);
			modelsMock.Users.findOneById.resolves({ username: 'test' });
			modelsMock.Messages.findOneById.resolves({ reactions: { ':test:': { usernames: ['testxxxx'] } } });
			expect(await executeSetReaction('test', 'test', 'test', false)).to.be.undefined;
		});
		it('should fail if room does not exist', async () => {
			modelsMock.EmojiCustom.countByNameOrAlias.resolves(1);
			modelsMock.Users.findOneById.resolves({ username: 'test' });
			modelsMock.Messages.findOneById.resolves({ reactions: { ':test:': { usernames: ['test'] } } });
			modelsMock.Rooms.findOneById.resolves(undefined);
			await expect(executeSetReaction('test', 'test', 'test')).to.be.rejectedWith('error-not-allowed');
		});
		it('should fail if user doesnt have acccess to the room', async () => {
			modelsMock.EmojiCustom.countByNameOrAlias.resolves(1);
			modelsMock.Users.findOneById.resolves({ username: 'test' });
			modelsMock.Messages.findOneById.resolves({ reactions: { ':test:': { usernames: ['test'] } } });
			modelsMock.Rooms.findOneById.resolves({ t: 'd' });
			canAccessRoomAsyncMock.resolves(false);
			await expect(executeSetReaction('test', 'test', 'test')).to.be.rejectedWith('not-authorized');
		});
		it('should call setReaction with correct params', async () => {
			modelsMock.EmojiCustom.countByNameOrAlias.resolves(1);
			modelsMock.Users.findOneById.resolves({ username: 'test' });
			modelsMock.Messages.findOneById.resolves({ reactions: { ':test:': { usernames: ['test'] } } });
			modelsMock.Rooms.findOneById.resolves({ t: 'c' });
			canAccessRoomAsyncMock.resolves(true);

			const res = await executeSetReaction('test', 'test', 'test');
			expect(res).to.be.undefined;
		});
		it('should use the message from param when the type is not an string', async () => {
			modelsMock.EmojiCustom.countByNameOrAlias.resolves(1);
			modelsMock.Users.findOneById.resolves({ username: 'test' });
			modelsMock.Rooms.findOneById.resolves({ t: 'c' });
			canAccessRoomAsyncMock.resolves(true);

			await executeSetReaction('test', 'test', { reactions: { ':test:': { usernames: ['test'] } } });
			expect(modelsMock.Messages.findOneById.calledOnce).to.be.false;
		});
	});
	describe('setReaction', () => {
		beforeEach(() => {
			canAccessRoomAsyncMock.reset();
			hasPermissionAsyncMock.reset();
			isTheLastMessageMock.reset();
			modelsMock.Messages.addReaction.reset();
			modelsMock.Messages.removeReaction.reset();
			modelsMock.Rooms.addReactionInLastMessage.reset();
			modelsMock.Rooms.removeReactionInLastMessage.reset();
			callbacksRunMock.reset();
			notifyOnMessageChangeMock.reset();
		});
		it('should throw an error if user is muted from the room', async () => {
			const room = {
				muted: ['test'],
			};
			const user = {
				username: 'test',
			};
			const message = {
				_id: 'test',
			};
			await expect(setReaction(room, user, message, ':test:')).to.be.rejectedWith('error-not-allowed');
		});
		it('should throw an error if room is readonly and cannot be reacted when readonly and user trying doesnt have permissions and user is not unmuted from room', async () => {
			const room = {
				ro: true,
				reactWhenReadOnly: false,
			};
			const user = {
				username: 'test',
			};
			const message = {
				_id: 'test',
			};
			canAccessRoomAsyncMock.resolves(false);
			await expect(setReaction(room, user, message, ':test:')).to.be.rejectedWith("You can't send messages because the room is readonly.");
		});
		it('should call Messages.removeReaction when userAlreadyReacted is true', async () => {
			const room = {
				_id: 'test',
			};
			const user = {
				username: 'test',
			};
			const message = {
				_id: 'test',
				reactions: {
					':test:': {
						usernames: ['test'],
					},
				},
			};
			const reaction = ':test:';
			const updatedMessage = { _id: 'test' };
			modelsMock.Messages.removeReaction.resolves(updatedMessage);

			await setReaction(room, user, message, reaction, true);
			expect(modelsMock.Messages.removeReaction.calledWith(message._id, reaction, user.username)).to.be.true;
			expect(modelsMock.Rooms.removeReactionInLastMessage.called).to.be.false;
		});
		it('should call Rooms.removeReactionInLastMessage when userAlreadyReacted is true and message is the last one', async () => {
			const room = {
				_id: 'test',
				lastMessage: 'test',
			};
			const user = {
				username: 'test',
			};
			const message = {
				_id: 'test',
				reactions: {
					':test:': {
						usernames: ['test'],
					},
				},
			};
			const reaction = ':test:';
			const updatedMessage = { _id: 'test' };
			modelsMock.Messages.removeReaction.resolves(updatedMessage);

			isTheLastMessageMock.returns(true);

			await setReaction(room, user, message, reaction, true);
			expect(modelsMock.Messages.removeReaction.calledWith(message._id, reaction, user.username)).to.be.true;
			expect(modelsMock.Rooms.removeReactionInLastMessage.calledWith(room._id, message._id, reaction, user.username)).to.be.true;
		});
		it('should return early without side effects when Messages.removeReaction returns null', async () => {
			const room = {
				_id: 'test',
				lastMessage: 'test',
			};
			const user = {
				username: 'test',
			};
			const message = {
				_id: 'test',
				reactions: {
					':test:': {
						usernames: ['test'],
					},
				},
			};
			const reaction = ':test:';
			modelsMock.Messages.removeReaction.resolves(null);
			isTheLastMessageMock.returns(true);

			await setReaction(room, user, message, reaction, true);
			expect(modelsMock.Rooms.removeReactionInLastMessage.called).to.be.false;
			expect(callbacksRunMock.called).to.be.false;
			expect(notifyOnMessageChangeMock.called).to.be.false;
		});
		it('should call afterUnsetReaction callback with the updated message and oldMessage snapshot when userAlreadyReacted is true', async () => {
			const room = {
				_id: 'test',
			};
			const user = {
				username: 'test',
			};
			const message = {
				_id: 'test',
				reactions: {
					':test:': {
						usernames: ['test'],
					},
				},
			};
			const reaction = ':test:';
			const updatedMessage = { _id: 'test', reactions: { ':other:': { usernames: ['bob'] } } };
			modelsMock.Messages.removeReaction.resolves(updatedMessage);

			await setReaction(room, user, message, reaction, true);
			expect(
				callbacksRunMock.calledWith(
					'afterUnsetReaction',
					updatedMessage,
					sinon.match({ user, reaction, shouldReact: false, oldMessage: message }),
				),
			).to.be.true;
			expect(notifyOnMessageChangeMock.calledWith({ id: updatedMessage._id })).to.be.true;
		});
		it('should call Messages.addReaction when userAlreadyReacted is false', async () => {
			const room = {
				_id: 'test',
			};
			const user = {
				username: 'test',
			};
			const message = {
				_id: 'test',
			};
			const reaction = ':test:';
			const updatedMessage = { _id: 'test', reactions: { ':test:': { usernames: ['test'] } } };
			modelsMock.Messages.addReaction.resolves(updatedMessage);

			await setReaction(room, user, message, reaction, false);
			expect(modelsMock.Messages.addReaction.calledWith(message._id, reaction, user.username)).to.be.true;
			expect(modelsMock.Rooms.addReactionInLastMessage.called).to.be.false;
		});
		it('should call Rooms.addReactionInLastMessage when userAlreadyReacted is false and message is the last one', async () => {
			const room = {
				_id: 'x5',
				lastMessage: 'test',
			};
			const user = {
				username: 'test',
			};
			const message = {
				_id: 'test',
			};
			const reaction = ':test:';
			const updatedMessage = { _id: 'test', reactions: { ':test:': { usernames: ['test'] } } };
			modelsMock.Messages.addReaction.resolves(updatedMessage);

			isTheLastMessageMock.returns(true);

			await setReaction(room, user, message, reaction, false);
			expect(modelsMock.Messages.addReaction.calledWith(message._id, reaction, user.username)).to.be.true;
			expect(modelsMock.Rooms.addReactionInLastMessage.calledWith(room._id, message._id, reaction, user.username)).to.be.true;
		});
		it('should return early without side effects when Messages.addReaction returns null', async () => {
			const room = {
				_id: 'x5',
				lastMessage: 'test',
			};
			const user = {
				username: 'test',
			};
			const message = {
				_id: 'test',
			};
			const reaction = ':test:';
			modelsMock.Messages.addReaction.resolves(null);
			isTheLastMessageMock.returns(true);

			await setReaction(room, user, message, reaction, false);
			expect(modelsMock.Rooms.addReactionInLastMessage.called).to.be.false;
			expect(callbacksRunMock.called).to.be.false;
			expect(notifyOnMessageChangeMock.called).to.be.false;
		});
		it('should call afterSetReaction callback with the updated message when userAlreadyReacted is false', async () => {
			const room = {
				_id: 'test',
			};
			const user = {
				username: 'test',
			};
			const message = {
				_id: 'test',
			};
			const reaction = ':test:';
			const updatedMessage = { _id: 'test', reactions: { ':test:': { usernames: ['test'] } } };
			modelsMock.Messages.addReaction.resolves(updatedMessage);

			await setReaction(room, user, message, reaction, false);
			expect(callbacksRunMock.calledWith('afterSetReaction', updatedMessage, sinon.match({ user, reaction, shouldReact: true }))).to.be
				.true;
			expect(notifyOnMessageChangeMock.calledWith({ id: updatedMessage._id })).to.be.true;
		});
		it('should return undefined on a successful reaction', async () => {
			const room = {
				_id: 'test',
			};
			const user = {
				username: 'test',
			};
			const message = {
				_id: 'test',
			};
			const reaction = ':test:';
			modelsMock.Messages.addReaction.resolves({ _id: 'test', reactions: { ':test:': { usernames: ['test'] } } });

			expect(await setReaction(room, user, message, reaction, false)).to.be.undefined;
		});
	});
});
