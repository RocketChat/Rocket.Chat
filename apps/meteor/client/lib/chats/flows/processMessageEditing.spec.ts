import { processMessageEditing } from './processMessageEditing';
import { createFakeMessage } from '../../../../tests/mocks/data';
import { dispatchToastMessage } from '../../toast';
import type { ChatAPI } from '../ChatAPI';

jest.mock('../../toast', () => ({ dispatchToastMessage: jest.fn() }));

const createMockChat = (
	drafts: Map<string | undefined, string>,
	callOrder: string[],
	options: { getMID?: () => string | undefined; updateMessage?: () => Promise<void> } = {},
) =>
	({
		composer: {
			clear: jest.fn(() => {
				callOrder.push('clear');
			}),
			setText: jest.fn((value: string) => {
				callOrder.push(`setText:${value}`);
			}),
		},
		currentEditingMessage: {
			getMID: options.getMID ?? (() => 'msg-1'),
			stop: jest.fn(async () => {
				await Promise.resolve();
				callOrder.push('stop');
			}),
		},
		data: {
			updateMessage: jest.fn(
				options.updateMessage ??
					(async () => {
						callOrder.push('updateMessage');
					}),
			),
			getDraft: jest.fn(async (mid: string | undefined) => drafts.get(mid)),
			discardDraft: jest.fn(async (mid: string | undefined) => {
				callOrder.push(`discardDraft:${String(mid)}`);
				drafts.delete(mid);
			}),
		},
	}) as unknown as ChatAPI;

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
		const chat = createMockChat(drafts, callOrder);

		const result = await processMessageEditing(chat, createFakeMessage({ _id: 'msg-1', msg: 'Updated message' }));

		expect(result).toBe(true);
		expect(dispatchToastMessage).not.toHaveBeenCalled();
		expect(drafts.size).toBe(0);
		expect(callOrder).toEqual(['clear', 'updateMessage', 'stop', 'discardDraft:msg-1', 'discardDraft:undefined']);
	});

	it('restores the pre-edit room draft to the composer and clears the undefined slot if updateMessage fails', async () => {
		const drafts = new Map<string | undefined, string>([
			['msg-1', 'unsaved edit draft'],
			[undefined, 'KEEP ME'],
		]);
		const callOrder: string[] = [];
		const chat = createMockChat(drafts, callOrder, {
			updateMessage: async () => {
				callOrder.push('updateMessage');
				throw new Error('Network error');
			},
		});

		const result = await processMessageEditing(chat, createFakeMessage({ _id: 'msg-1', msg: 'Updated message' }));

		expect(result).toBe(true);
		expect(dispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: expect.any(Error) });
		expect(drafts.get('msg-1')).toBe('unsaved edit draft');
		expect(drafts.has(undefined)).toBe(false);
		expect(callOrder).toEqual(['clear', 'updateMessage', 'stop', 'setText:KEEP ME', 'discardDraft:undefined']);
	});

	it('does not stop a newer edit or discard its room draft when switching messages during update', async () => {
		const drafts = new Map<string | undefined, string>([
			['msg-1', 'first edit draft'],
			[undefined, 'NEW ROOM DRAFT'],
		]);
		const callOrder: string[] = [];
		let activeMid: string | undefined = 'msg-1';
		const chat = createMockChat(drafts, callOrder, {
			getMID: () => activeMid,
			updateMessage: async () => {
				callOrder.push('updateMessage');
				activeMid = 'msg-2';
			},
		});

		const result = await processMessageEditing(chat, createFakeMessage({ _id: 'msg-1', msg: 'Updated message' }));

		expect(result).toBe(true);
		expect(chat.currentEditingMessage.stop).not.toHaveBeenCalled();
		expect(drafts.has('msg-1')).toBe(false);
		expect(drafts.get(undefined)).toBe('NEW ROOM DRAFT');
		expect(callOrder).toEqual(['clear', 'updateMessage', 'discardDraft:msg-1']);
	});
});
