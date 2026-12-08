import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { requireFresh } from '../../../tests/mocks/utils/requireFresh';

let recordInteractionView: typeof import('./recordedViews').recordInteractionView;
let withRecordedView: typeof import('./recordedViews').withRecordedView;

const mockSaveView = sinon.stub();
const mockFindOneByIdForUser = sinon.stub();
const mockFindOneByExternalIdForUser = sinon.stub();

const appView = { id: 'view', title: { type: 'plain_text', text: 'Form' }, blocks: [{ type: 'divider' }] };

describe('recordedViews', () => {
	before(() => {
		mock.module('@rocket.chat/logger', {
			exports: { Logger: sinon.stub().callsFake(() => ({ debug: sinon.stub(), error: sinon.stub(), warn: sinon.stub() })) },
		});
		mock.module('@rocket.chat/random', { exports: { Random: { id: () => 'new-hash' } } });
		mockModel('UiKitViews', {
			saveView: mockSaveView,
			findOneByIdForUser: mockFindOneByIdForUser,
			findOneByExternalIdForUser: mockFindOneByExternalIdForUser,
		});
		({ recordInteractionView, withRecordedView } = requireFresh<typeof import('./recordedViews')>(require, './recordedViews'));
	});
	after(() => mock.restoreAll());
	beforeEach(() => {
		mockSaveView.reset();
		mockFindOneByIdForUser.reset();
		mockFindOneByExternalIdForUser.reset();
	});

	describe('recordInteractionView', () => {
		it('records the modal an app opens for a user', async () => {
			await recordInteractionView({ type: 'modal.open', view: { ...appView } }, 'app', 'user');

			sinon.assert.calledWithExactly(mockSaveView, {
				viewId: 'view',
				appId: 'app',
				userId: 'user',
				type: 'modal',
				view: { ...appView, hash: 'new-hash' },
			});
		});

		it('records a pushed modal and returns the new hash in the view the user gets', async () => {
			const interaction = { type: 'modal.push', view: { ...appView } };

			await recordInteractionView(interaction, 'app', 'user');

			sinon.assert.calledWithExactly(mockSaveView, sinon.match({ type: 'modal' }));
			expect(interaction.view).to.have.property('hash', 'new-hash');
		});

		it('records the metadata the app sets', async () => {
			await recordInteractionView(
				{ type: 'modal.open', view: { ...appView, private_metadata: 'step=1', external_id: 'x' } },
				'app',
				'user',
			);

			sinon.assert.calledWithExactly(mockSaveView, sinon.match({ view: sinon.match({ private_metadata: 'step=1', external_id: 'x' }) }));
		});

		it('updates the view found by external_id, whatever id the update carries', async () => {
			mockFindOneByIdForUser.resolves(null);
			mockFindOneByExternalIdForUser.resolves({ viewId: 'view', view: { ...appView, external_id: 'x' } });
			const interaction = { type: 'modal.update', view: { id: 'random', external_id: 'x', blocks: [] } };

			expect(await recordInteractionView(interaction, 'app', 'user')).to.equal(true);

			sinon.assert.calledWithExactly(mockFindOneByExternalIdForUser, 'x', 'app', 'user');
			expect(interaction.view.id).to.equal('view');
			sinon.assert.calledWithExactly(mockSaveView, sinon.match({ viewId: 'view' }));
		});

		it('skips an update whose external_id matches no view', async () => {
			mockFindOneByIdForUser.resolves(null);
			mockFindOneByExternalIdForUser.resolves(null);

			expect(
				await recordInteractionView({ type: 'modal.update', view: { id: 'r', external_id: 'x', blocks: [] } }, 'app', 'user'),
			).to.equal(false);
			expect(mockSaveView.called).to.be.false;
		});

		it('skips an update to a view the user has no record of', async () => {
			mockFindOneByIdForUser.resolves(null);

			expect(await recordInteractionView({ type: 'modal.update', view: { id: 'gone', blocks: [] } }, 'app', 'user')).to.equal(false);
			expect(mockSaveView.called).to.be.false;
		});

		it('skips a stale update, whose hash is not the saved one', async () => {
			mockFindOneByIdForUser.resolves({ view: { ...appView, hash: 'saved' } });

			expect(await recordInteractionView({ type: 'modal.update', view: { id: 'view', hash: 'old', blocks: [] } }, 'app', 'user')).to.equal(
				false,
			);
			expect(mockSaveView.called).to.be.false;
		});

		it('accepts an update that carries the saved hash', async () => {
			mockFindOneByIdForUser.resolves({ view: { ...appView, hash: 'saved' } });

			expect(
				await recordInteractionView({ type: 'modal.update', view: { id: 'view', hash: 'saved', blocks: [] } }, 'app', 'user'),
			).to.equal(true);
			sinon.assert.calledWithExactly(mockSaveView, sinon.match({ view: sinon.match({ hash: 'new-hash' }) }));
		});

		it('merges an update into the recorded view, as the client does', async () => {
			mockFindOneByIdForUser.resolves({ view: appView });

			await recordInteractionView({ type: 'contextual_bar.update', view: { id: 'view', blocks: [] } }, 'app', 'user');

			expect(mockSaveView.firstCall.args[0]).to.deep.include({
				type: 'contextual_bar',
				view: { ...appView, blocks: [], hash: 'new-hash' },
			});
		});

		it('removes private_metadata from the view the user gets, after saving it', async () => {
			const interaction = { type: 'modal.open', view: { ...appView, private_metadata: 'secret' } };

			await recordInteractionView(interaction, 'app', 'user');

			sinon.assert.calledWithExactly(mockSaveView, sinon.match({ view: sinon.match({ private_metadata: 'secret' }) }));
			expect(interaction.view).to.not.have.property('private_metadata');
		});

		it('keeps the recorded private_metadata when an update leaves the field out', async () => {
			mockFindOneByIdForUser.resolves({ view: { ...appView, private_metadata: 's' } });
			const interaction = { type: 'modal.update', view: { id: 'view', blocks: [] } };

			await recordInteractionView(interaction, 'app', 'user');

			sinon.assert.calledWithExactly(mockSaveView, sinon.match({ view: sinon.match({ private_metadata: 's' }) }));
			expect(interaction.view).to.not.have.property('private_metadata');
		});

		it('records an opened banner by its viewId, without the interaction fields', async () => {
			const interaction = { type: 'banner.open', triggerId: 't', appId: 'app', viewId: 'b1', blocks: [], private_metadata: 'secret' };

			await recordInteractionView(interaction, 'app', 'user');

			sinon.assert.calledWithExactly(mockSaveView, {
				viewId: 'b1',
				appId: 'app',
				userId: 'user',
				type: 'banner',
				view: { appId: 'app', viewId: 'b1', blocks: [], private_metadata: 'secret', hash: 'new-hash' },
			});
			expect(interaction).to.not.have.property('private_metadata');
		});

		it('merges a banner update into the recorded banner', async () => {
			mockFindOneByIdForUser.resolves({ view: { viewId: 'b1', blocks: [], title: 'Old' } });

			await recordInteractionView({ type: 'banner.update', view: { viewId: 'b1', title: 'New' } }, 'app', 'user');

			sinon.assert.calledWithExactly(mockFindOneByIdForUser, 'b1', 'app', 'user');
			expect(mockSaveView.firstCall.args[0]).to.deep.include({
				viewId: 'b1',
				type: 'banner',
				view: { viewId: 'b1', blocks: [], title: 'New', hash: 'new-hash' },
			});
		});

		it('does not deliver the interaction when the view cannot be saved', async () => {
			mockSaveView.rejects(new Error('duplicate key'));

			expect(await recordInteractionView({ type: 'modal.open', view: { ...appView } }, 'app', 'user')).to.equal(false);
		});

		(
			[
				['an interaction with no view', { type: 'errors', errors: {} }, 'user'],
				['a banner close', { type: 'banner.close', viewId: 'view' }, 'user'],
				['a visitor, who has no user id', { type: 'modal.open', view: appView }, undefined],
			] as const
		).forEach(([name, interaction, userId]) => {
			it(`records nothing for ${name}`, async () => {
				await recordInteractionView(interaction, 'app', userId);

				expect(mockSaveView.called).to.be.false;
			});
		});
	});

	describe('withRecordedView', () => {
		it('replaces what the client sent with the recorded view, keeping the state the user filled in', async () => {
			mockFindOneByIdForUser.resolves({ view: appView });

			const view = await withRecordedView({ id: 'view', blocks: [{ type: 'forged' }], state: { name: { name: 'Ada' } } }, 'app', 'user');

			sinon.assert.calledWithExactly(mockFindOneByIdForUser, 'view', 'app', 'user');
			expect(view).to.deep.equal({ ...appView, state: { name: { name: 'Ada' } } });
		});

		it('returns the private_metadata the app saved and ignores one the client forged', async () => {
			mockFindOneByIdForUser.resolves({ view: { ...appView, private_metadata: 'saved' } });

			const view = await withRecordedView({ id: 'view', private_metadata: 'forged', state: {} }, 'app', 'user');

			expect(view).to.have.property('private_metadata', 'saved');
		});

		it('drops metadata the client adds when the app saved none', async () => {
			mockFindOneByIdForUser.resolves({ view: appView });

			const view = await withRecordedView({ id: 'view', private_metadata: 'forged', submit_disabled: false, state: {} }, 'app', 'user');

			expect(view).to.not.have.property('private_metadata');
			expect(view).to.not.have.property('submit_disabled');
		});

		it('refuses a view the server has no record of', async () => {
			mockFindOneByIdForUser.resolves(null);

			expect(await withRecordedView({ id: 'view', private_metadata: 'forged', state: {} }, 'app', 'user')).to.be.null;
		});

		it('refuses a view when the record cannot be read', async () => {
			mockFindOneByIdForUser.rejects(new Error('down'));

			expect(await withRecordedView({ id: 'view', state: {} }, 'app', 'user')).to.be.null;
		});

		it('refuses a user view that names no id', async () => {
			expect(await withRecordedView({ state: {} }, 'app', 'user')).to.be.null;
		});

		it('passes the view through for a visitor, who has no user id', async () => {
			const clientView = { id: 'view', state: {} };

			expect(await withRecordedView(clientView, 'app', undefined)).to.equal(clientView);
		});
	});
});
