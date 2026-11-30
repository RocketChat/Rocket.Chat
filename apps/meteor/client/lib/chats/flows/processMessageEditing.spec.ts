import { processMessageEditing } from './processMessageEditing';
import { createFakeMessage } from '../../../../tests/mocks/data';
import { dispatchToastMessage } from '../../toast';
import type { ChatAPI } from '../ChatAPI';

jest.mock('../../toast', () => ({ dispatchToastMessage: jest.fn() }));

describe('processMessageEditing', () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	it('awaits stop() and discards both the message edit draft and pre-edit room draft after saving', async () => {
		const drafts = new Map<string | undefined, string>([
			['msg-1', 'stale edit draft'],
			[undefined, 'OLD ROOM DRAFT'],
		]);
		const callOrder: string[] = [];

		const chat = {
			composer: {
				clear: jest.fn(() => {
					callOrder.push('clear');
				}),
			},
			currentEditingMessage: {
				getMID: () => 'msg-1',
				stop: jest.fn(async () => {
					callOrder.push('stop');
				}),
			},
			data: {
				updateMessage: jest.fn(async () => {
					callOrder.push('updateMessage');
				}),
				discardDraft: jest.fn(async (mid: string | undefined) => {
					callOrder.push(`discardDraft:${String(mid)}`);
					drafts.delete(mid);
				}),
			},
		} as unknown as ChatAPI;

		const result = await processMessageEditing(chat, createFakeMessage({ _id: 'msg-1', msg: 'Updated message' }));

		expect(result).toBe(true);
		expect(dispatchToastMessage).not.toHaveBeenCalled();
		expect(drafts.size).toBe(0);
		expect(callOrder).toEqual(['clear', 'updateMessage', 'stop', 'discardDraft:msg-1', 'discardDraft:undefined']);
	});
});
