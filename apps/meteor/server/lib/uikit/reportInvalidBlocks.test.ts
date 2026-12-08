import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

import { requireFresh } from '../../../tests/mocks/utils/requireFresh';

let reportInvalidBlocks: typeof import('./reportInvalidBlocks').reportInvalidBlocks;
let reportInvalidInteractionBlocks: typeof import('./reportInvalidBlocks').reportInvalidInteractionBlocks;

const mockWarn = sinon.stub<[{ errors: unknown[] }], void>();
const mockValidateLayoutBlocks = sinon.stub();
const mockSettingsGet = sinon.stub<[string], boolean>();

const error = (index: number) => ({ path: `$input[${index}].type`, expected: 'string' });

describe('reportInvalidBlocks', () => {
	before(() => {
		mock.module('@rocket.chat/logger', { exports: { Logger: sinon.stub().callsFake(() => ({ warn: mockWarn })) } });
		mock.module('@rocket.chat/ui-kit/validateLayoutBlocks', {
			exports: {
				maxBlocksPerMessage: 50,
				maxBlocksPerView: 100,
				maxChartsPerMessage: 2,
				validateLayoutBlocks: mockValidateLayoutBlocks,
			},
		});
		mock.module('../../settings', { exports: { settings: { get: mockSettingsGet } } });
		({ reportInvalidBlocks, reportInvalidInteractionBlocks } = requireFresh<typeof import('./reportInvalidBlocks')>(
			require,
			'./reportInvalidBlocks',
		));
	});
	after(() => mock.restoreAll());
	beforeEach(() => {
		mockWarn.resetHistory();
		mockValidateLayoutBlocks.reset();
		mockSettingsGet.reset();
	});

	describe('with rejection off', () => {
		it('logs nothing for a message without blocks or with valid blocks', () => {
			mockValidateLayoutBlocks.returns([]);

			reportInvalidBlocks(undefined, { where: 'message' });
			reportInvalidBlocks([{ type: 'divider' }], { where: 'message' });

			expect(mockValidateLayoutBlocks.callCount).to.equal(1);
			expect(mockWarn.called).to.be.false;
		});

		it('logs where invalid blocks came from, with the first ten errors and their count, and lets the message through', () => {
			mockValidateLayoutBlocks.returns(Array.from({ length: 12 }, (_, index) => error(index)));

			expect(() => reportInvalidBlocks([{}], { where: 'message', rid: 'GENERAL', userId: 'user' })).to.not.throw();

			sinon.assert.calledWithExactly(
				mockWarn,
				sinon.match({
					where: 'message',
					rid: 'GENERAL',
					userId: 'user',
					errorCount: 12,
				}),
			);
			expect(mockWarn.getCall(0).args[0].errors).to.deep.include(error(0));
			expect(mockWarn.getCall(0).args[0].errors).to.have.lengthOf(10);
		});

		it('checks the blocks of the view an interaction opens against the view limit, and keeps the interaction', () => {
			mockValidateLayoutBlocks.returns([error(0)]);

			expect(reportInvalidInteractionBlocks({ type: 'errors', errors: {} }, { where: 'ui.interaction', appId: 'app' })).to.equal(false);
			expect(
				reportInvalidInteractionBlocks({ type: 'modal.open', view: { blocks: [{}] } }, { where: 'ui.interaction', appId: 'app' }),
			).to.equal(false);

			expect(mockValidateLayoutBlocks.callCount).to.equal(1);
			sinon.assert.calledWithExactly(mockValidateLayoutBlocks, [{}], 100, { maxCharts: undefined });
			sinon.assert.calledWithExactly(mockWarn, sinon.match({ where: 'ui.interaction', appId: 'app' }));
		});
	});

	describe('with rejection on', () => {
		beforeEach(() => {
			mockSettingsGet.callsFake((id: string) => id === 'UiKit_Reject_Invalid_Blocks');
		});

		it('throws error-invalid-blocks for a message with invalid blocks, after logging it, and checks the message limit', () => {
			mockValidateLayoutBlocks.returns([error(0)]);

			expect(() => reportInvalidBlocks([{}], { where: 'message' }))
				.to.throw()
				.with.property('error', 'error-invalid-blocks');

			sinon.assert.calledWithExactly(mockValidateLayoutBlocks, [{}], 50, { maxCharts: 2 });
			expect(mockWarn.callCount).to.equal(1);
		});

		it('lets a message with valid blocks through', () => {
			mockValidateLayoutBlocks.returns([]);

			expect(() => reportInvalidBlocks([{ type: 'divider' }], { where: 'message' })).to.not.throw();
		});

		it('drops an interaction whose view has invalid blocks and keeps the others', () => {
			mockValidateLayoutBlocks
				.onFirstCall()
				.returns([error(0)])
				.onSecondCall()
				.returns([]);

			expect(reportInvalidInteractionBlocks({ view: { blocks: [{}] } }, { where: 'ui.interaction' })).to.equal(true);
			expect(reportInvalidInteractionBlocks({ view: { blocks: [] } }, { where: 'ui.interaction' })).to.equal(false);
			expect(reportInvalidInteractionBlocks({ type: 'errors' }, { where: 'ui.interaction' })).to.equal(false);
		});
	});
});
