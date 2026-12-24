import * as assert from 'node:assert';
import { describe, it } from 'node:test';

import type { IMessage } from '@rocket.chat/apps-engine/definition/messages/IMessage';
import type { IUser } from '@rocket.chat/apps-engine/definition/users/IUser';
import type { LayoutBlock } from '@rocket.chat/ui-kit';

import { UIHelper } from '../../UIHelper';
import { MessageBuilder } from '../builders/MessageBuilder';

const section = (text: string) => ({ type: 'section', text: { type: 'plain_text', text } }) as unknown as LayoutBlock;

describe('MessageBuilder block updates', () => {
	it('tracks appended blocks on an existing message', () => {
		const first = section('first');
		const second = section('second');
		const builder = new MessageBuilder();
		builder.setUpdateData({ blocks: [first] } as IMessage, {} as IUser);
		builder.addBlocks([second]);

		assert.deepStrictEqual(builder.getChanges().blocks, [first, second]);
	});

	it('tracks the latest blocks after setBlocks and ID assignment', () => {
		const first = section('first');
		const second = section('second');
		const builder = new MessageBuilder();
		builder.setBlocks([first]);
		builder.addBlocks([second]);
		UIHelper.assignIds(builder.getBlocks()!, 'app-id');

		assert.deepStrictEqual(builder.getChanges().blocks, [first, second]);
		assert.ok((builder.getChanges().blocks as any[]).every((block) => block.blockId && block.appId === 'app-id'));
	});
});
