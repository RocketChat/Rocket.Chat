import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

let isComposerInteractionAllowed: typeof import('./composerInteractions').isComposerInteractionAllowed;
let isComposerInteraction: typeof import('./composerInteractions').isComposerInteraction;

const mockWarn = sinon.stub();
const mockFindOneById = sinon.stub();
const mockCanAccessRoom = sinon.stub();

const source = { appId: 'app', userId: 'user', rid: 'room' };
const insert = { type: 'composer.insert', triggerId: 't', appId: 'app', rid: 'room', text: 'hello' };
const quote = { type: 'composer.quote', triggerId: 't', appId: 'app', rid: 'room', mid: 'message' };

describe('isComposerInteractionAllowed', () => {
	before(async () => {
		mock.module('@rocket.chat/logger', { exports: { Logger: sinon.stub().callsFake(() => ({ warn: mockWarn })) } });
		mock.module('../authorization/canAccessRoom', { exports: { canAccessRoomIdAsync: mockCanAccessRoom } });
		mockModel('Messages', { findOneById: mockFindOneById });
		({ isComposerInteractionAllowed, isComposerInteraction } = await import('./composerInteractions'));
	});
	after(() => mock.restoreAll());
	beforeEach(() => {
		mockWarn.reset();
		mockFindOneById.reset();
		mockCanAccessRoom.reset();
		mockCanAccessRoom.resolves(true);
	});

	it('recognizes composer interactions', () => {
		expect(isComposerInteraction(insert)).to.equal(true);
		expect(isComposerInteraction(quote)).to.equal(true);
		expect(isComposerInteraction({ type: 'modal.open' })).to.equal(false);
		expect(isComposerInteraction(undefined)).to.equal(false);
	});

	it('lets answers of any other kind through without looking anything up', async () => {
		expect(await isComposerInteractionAllowed(undefined, source)).to.equal(true);
		expect(await isComposerInteractionAllowed({ type: 'modal.open' }, source)).to.equal(true);
		sinon.assert.notCalled(mockFindOneById);
		sinon.assert.notCalled(mockCanAccessRoom);
	});

	it('allows an insert into the room of the interaction', async () => {
		expect(await isComposerInteractionAllowed(insert, source)).to.equal(true);
		sinon.assert.calledWithExactly(mockCanAccessRoom, 'room', 'user');
	});

	it('drops an insert into another room and logs it', async () => {
		expect(await isComposerInteractionAllowed({ ...insert, rid: 'other' }, source)).to.equal(false);
		sinon.assert.calledWithMatch(mockWarn, { appId: 'app', userId: 'user', type: 'composer.insert' });
	});

	it('drops an answer with an invalid payload', async () => {
		expect(await isComposerInteractionAllowed({ ...insert, mode: 'prepend' }, source)).to.equal(false);
	});

	it('drops an answer when there is no user, such as a visitor', async () => {
		expect(await isComposerInteractionAllowed(insert, { appId: 'app', rid: 'room' })).to.equal(false);
	});

	it('drops an answer for a room the user cannot access', async () => {
		mockCanAccessRoom.resolves(false);

		expect(await isComposerInteractionAllowed(insert, source)).to.equal(false);
	});

	[{ $ne: 'x' }, ['room'], 42, ''].forEach((rid) => {
		it(`treats a room that is not a non-empty string (${JSON.stringify(rid)}) as no room`, async () => {
			expect(await isComposerInteractionAllowed(insert, { appId: 'app', userId: 'user', rid })).to.equal(false);
			sinon.assert.notCalled(mockFindOneById);
		});
	});

	it('does not look up a message whose id is not a string', async () => {
		expect(await isComposerInteractionAllowed(insert, { appId: 'app', userId: 'user', mid: { $ne: 'x' } })).to.equal(false);
		sinon.assert.notCalled(mockFindOneById);
	});

	it('resolves the room of the interaction from its message when it has no room', async () => {
		mockFindOneById.resolves({ rid: 'room' });

		expect(await isComposerInteractionAllowed(insert, { appId: 'app', userId: 'user', mid: 'origin' })).to.equal(true);
		sinon.assert.calledWithExactly(mockFindOneById, 'origin', { projection: { rid: 1 } });
	});

	it('drops an answer to an interaction that has neither a room nor a message', async () => {
		expect(await isComposerInteractionAllowed(insert, { appId: 'app', userId: 'user' })).to.equal(false);
	});

	describe('threads', () => {
		it('requires the thread of the interaction when it is known', async () => {
			expect(await isComposerInteractionAllowed({ ...insert, tmid: 'thread' }, { ...source, thread: { tmid: 'thread' } })).to.equal(true);
			expect(await isComposerInteractionAllowed(insert, { ...source, thread: {} })).to.equal(true);
		});

		it('drops an answer for another thread, or for a thread when the interaction came from the room', async () => {
			expect(await isComposerInteractionAllowed({ ...insert, tmid: 'other' }, { ...source, thread: { tmid: 'thread' } })).to.equal(false);
			expect(await isComposerInteractionAllowed({ ...insert, tmid: 'thread' }, { ...source, thread: {} })).to.equal(false);
			expect(await isComposerInteractionAllowed(insert, { ...source, thread: { tmid: 'thread' } })).to.equal(false);
		});

		it('allows a thread of the room when the interaction cannot say which thread it came from', async () => {
			mockFindOneById.resolves({ rid: 'room' });

			expect(await isComposerInteractionAllowed({ ...insert, tmid: 'thread' }, source)).to.equal(true);
			sinon.assert.calledWithExactly(mockFindOneById, 'thread', { projection: { rid: 1 } });
		});

		it('drops a thread of another room, or one that does not exist', async () => {
			mockFindOneById.resolves({ rid: 'other' });
			expect(await isComposerInteractionAllowed({ ...insert, tmid: 'thread' }, source)).to.equal(false);

			mockFindOneById.resolves(null);
			expect(await isComposerInteractionAllowed({ ...insert, tmid: 'thread' }, source)).to.equal(false);
		});
	});

	it('allows quoting a message of the room of the interaction', async () => {
		mockFindOneById.resolves({ rid: 'room' });

		expect(await isComposerInteractionAllowed(quote, source)).to.equal(true);
		sinon.assert.calledWithExactly(mockFindOneById, 'message', { projection: { rid: 1 } });
	});

	it('drops a quote of a message of another room', async () => {
		mockFindOneById.resolves({ rid: 'other' });

		expect(await isComposerInteractionAllowed(quote, source)).to.equal(false);
	});

	it('drops a quote of a message that does not exist', async () => {
		mockFindOneById.resolves(null);

		expect(await isComposerInteractionAllowed(quote, source)).to.equal(false);
	});
});
