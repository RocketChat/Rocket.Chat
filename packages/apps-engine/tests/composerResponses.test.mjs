import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';

const require = createRequire(import.meta.url);
const { UIKitInteractionResponder } = require('@rocket.chat/apps-engine/definition/uikit/UIKitInteractionResponder');

const context = { appId: 'app', triggerId: 'trigger', user: { id: 'user' }, room: { id: 'room' } };

describe('the composer responses of the UiKit interaction responder', () => {
	it('fills the composer of the room of the interaction', () => {
		const response = new UIKitInteractionResponder(context).composerInsertResponse({ text: 'hello' });

		assert.deepEqual(response, {
			success: true,
			type: 'composer.insert',
			appId: 'app',
			triggerId: 'trigger',
			rid: 'room',
			text: 'hello',
		});
	});

	it('carries the mode and the thread of the interaction', () => {
		const response = new UIKitInteractionResponder({ ...context, threadId: 'thread' }).composerInsertResponse({
			text: 'hello',
			mode: 'append',
		});

		assert.equal(response.mode, 'append');
		assert.equal(response.tmid, 'thread');
	});

	it('quotes a message in the composer', () => {
		const response = new UIKitInteractionResponder(context).composerQuoteResponse({ messageId: 'message' });

		assert.deepEqual(response, {
			success: true,
			type: 'composer.quote',
			appId: 'app',
			triggerId: 'trigger',
			rid: 'room',
			mid: 'message',
		});
	});

	it('targets the thread of a block action that came from a thread', () => {
		const responder = new UIKitInteractionResponder({ ...context, threadId: 'thread' });

		assert.equal(responder.composerQuoteResponse({ messageId: 'message' }).tmid, 'thread');
	});

	it('answers that it failed, instead of throwing, to an interaction that did not happen in a room', () => {
		const responder = new UIKitInteractionResponder({ ...context, room: undefined });

		assert.deepEqual(responder.composerInsertResponse({ text: 'hello' }), { success: false });
		assert.deepEqual(responder.composerQuoteResponse({ messageId: 'message' }), { success: false });
	});
});
