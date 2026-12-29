import { processMessageEditing } from './processMessageEditing';
import { createFakeMessage } from '../../../../tests/mocks/data';
import { CurrentEditingMessage } from '../../CurrentEditingMessage';
import { dispatchToastMessage } from '../../toast';
import type { ChatAPI, ComposerAPI } from '../ChatAPI';

jest.mock('../../toast', () => ({ dispatchToastMessage: jest.fn() }));

const createStatefulComposer = (initialText = '') => {
	let text = initialText;
	let editing = false;

	return {
		get text() {
			return text;
		},
		get isEditing() {
			return editing;
		},
		clear: jest.fn(() => {
			text = '';
		}),
		setText: jest.fn((value: string) => {
			text = value;
		}),
		setEditingMode: jest.fn((value: boolean) => {
			editing = value;
		}),
	} as unknown as ComposerAPI & { readonly isEditing: boolean };
};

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
			saveDraft: jest.fn(async (mid: string | undefined, draft: string) => {
				callOrder.push(`saveDraft:${String(mid)}:${draft}`);
				drafts.set(mid, draft);
			}),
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

	it('preserves submitted edit text and restores the pre-edit room draft if updateMessage fails', async () => {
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
		expect(drafts.get('msg-1')).toBe('Updated message');
		expect(drafts.has(undefined)).toBe(false);
		expect(callOrder).toEqual([
			'clear',
			'updateMessage',
			'saveDraft:msg-1:Updated message',
			'stop',
			'setText:KEEP ME',
			'discardDraft:undefined',
		]);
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

	const createRealEditChat = (
		drafts: Map<string | undefined, string>,
		composer: ComposerAPI & { readonly isEditing: boolean },
		updateMessage: () => Promise<void>,
	) => {
		const chat = {
			composer,
			data: {
				findMessageByID: jest.fn(async () => createFakeMessage({ _id: 'msg-1', msg: 'Original message' })),
				updateMessage: jest.fn(updateMessage),
				getDraft: jest.fn(async (mid: string | undefined) => drafts.get(mid)),
				saveDraft: jest.fn(async (mid: string | undefined, draft: string) => {
					drafts.set(mid, draft);
				}),
				discardDraft: jest.fn(async (mid: string | undefined) => {
					drafts.delete(mid);
				}),
			},
		} as unknown as ChatAPI & { currentEditingMessage: CurrentEditingMessage };

		chat.currentEditingMessage = new CurrentEditingMessage(chat);
		chat.currentEditingMessage.setMID('msg-1');
		return chat;
	};

	it('retains the failed edit text and restores the pre-edit room draft with real CurrentEditingMessage', async () => {
		const drafts = new Map<string | undefined, string>([[undefined, 'KEEP ME']]);
		const composer = createStatefulComposer('Failed edit text');
		composer.setEditingMode(true);

		const chat = createRealEditChat(drafts, composer, async () => {
			throw new Error('Network error');
		});

		await processMessageEditing(chat, createFakeMessage({ _id: 'msg-1', msg: 'Failed edit text' }));

		expect(composer.text).toBe('KEEP ME');
		expect(composer.isEditing).toBe(false);
		expect(chat.currentEditingMessage.getMID()).toBeUndefined();
		expect(drafts.get('msg-1')).toBe('Failed edit text');
		expect(drafts.has(undefined)).toBe(false);
	});

	it('does not stop a reopened edit of the same message or discard its newer room draft during a pending update', async () => {
		const drafts = new Map<string | undefined, string>([[undefined, 'OLD DRAFT']]);
		const composer = createStatefulComposer('First attempt');
		composer.setEditingMode(true);

		let resolveUpdate!: () => void;
		const updatePromise = new Promise<void>((resolve) => {
			resolveUpdate = resolve;
		});

		const chat = createRealEditChat(drafts, composer, async () => updatePromise);

		const pendingSave = processMessageEditing(chat, createFakeMessage({ _id: 'msg-1', msg: 'First attempt' }));

		await chat.currentEditingMessage.cancel();
		drafts.set(undefined, 'NEW DRAFT');
		drafts.set('msg-1', 'New edit draft');
		chat.currentEditingMessage.setMID('msg-1');
		composer.setEditingMode(true);
		composer.setText('Second attempt');

		resolveUpdate();
		await pendingSave;

		expect(chat.currentEditingMessage.getMID()).toBe('msg-1');
		expect(composer.isEditing).toBe(true);
		expect(composer.text).toBe('Second attempt');
		expect(drafts.get('msg-1')).toBe('New edit draft');
		expect(drafts.get(undefined)).toBe('NEW DRAFT');
	});

	it('keeps text typed during a pending save if updateMessage fails while preserving the failed edit draft', async () => {
		const drafts = new Map<string | undefined, string>([[undefined, 'KEEP ME']]);
		const composer = createStatefulComposer('Failed edit text');
		composer.setEditingMode(true);

		let rejectUpdate!: (error: Error) => void;
		const updatePromise = new Promise<void>((_, reject) => {
			rejectUpdate = reject;
		});

		const chat = createRealEditChat(drafts, composer, async () => updatePromise);
		const pendingSave = processMessageEditing(chat, createFakeMessage({ _id: 'msg-1', msg: 'Failed edit text' }));

		composer.setText('NEXT');
		rejectUpdate(new Error('Network error'));
		await pendingSave;

		expect(composer.text).toBe('NEXT');
		expect(composer.isEditing).toBe(false);
		expect(drafts.get('msg-1')).toBe('Failed edit text');
		expect(drafts.has(undefined)).toBe(false);
	});
});
