import { after, before, beforeEach, describe, it, mock } from 'node:test';

import sinon from 'sinon';

const broadcast = sinon.stub();
const warn = sinon.stub();
const recordInteractionView = sinon.stub();

let UiInteractionBridge: any;

const orch = { debugLog: () => undefined, getManager: () => ({ getOneById: () => ({}) }) };

describe('UiInteractionBridge.notifyUser', () => {
	before(async () => {
		mock.module('@rocket.chat/apps/dist/server/bridges/UiInteractionBridge', { exports: { UiInteractionBridge: class {} } });
		mock.module('@rocket.chat/core-services', { exports: { api: { broadcast } } });
		mock.module('@rocket.chat/logger', { exports: { Logger: sinon.stub().callsFake(() => ({ warn })) } });
		mock.module('../../../lib/uikit/recordedViews', { exports: { recordInteractionView } });
		mock.module('../../../lib/uikit/reportInvalidBlocks', { exports: { reportInvalidInteractionBlocks: sinon.stub().returns(false) } });
		mock.module('../../../lib/uikit/composerInteractions', {
			exports: { isComposerInteraction: (interaction: { type: string }) => interaction.type.startsWith('composer.') },
		});
		({ UiInteractionBridge } = await import('./uiInteraction'));
	});
	after(() => mock.restoreAll());
	beforeEach(() => {
		broadcast.reset();
		warn.reset();
		recordInteractionView.reset();
		recordInteractionView.resolves(true);
	});

	['composer.insert', 'composer.quote'].forEach((type) => {
		it(`does not push a ${type} interaction to the user, because no interaction names the room`, async () => {
			await new UiInteractionBridge(orch).notifyUser({ id: 'user' }, { type, appId: 'app', triggerId: 't' }, 'app');

			sinon.assert.notCalled(broadcast);
			sinon.assert.calledOnce(warn);
		});
	});

	it('pushes any other interaction', async () => {
		const interaction = { type: 'modal.open', appId: 'app', triggerId: 't' };

		await new UiInteractionBridge(orch).notifyUser({ id: 'user' }, interaction, 'app');

		sinon.assert.calledWithExactly(broadcast, 'notify.uiInteraction', 'user', interaction);
	});
});
