import { Box, MessageBody, MessageContainer } from '@rocket.chat/fuselage';
import type { Options } from '@rocket.chat/message-parser';
import { parse } from '@rocket.chat/message-parser';
import type { Meta, StoryObj } from '@storybook/react';
import outdent from 'outdent';
import { Suspense } from 'react';

import Markup from './Markup';
import { MarkupInteractionContext } from './MarkupInteractionContext';

export default {
	component: Markup,
	decorators: [
		(Story) => (
			<Suspense fallback={null}>
				<MarkupInteractionContext.Provider value={{}}>
					<MessageContainer>
						<MessageBody>
							<Story />
						</MessageBody>
					</MessageContainer>
				</MarkupInteractionContext.Provider>
				{/* workaround? */}
				<Box />
			</Suspense>
		),
	],
	parameters: {
		docs: {
			source: {
				code: 'Disabled for this story, see https://github.com/storybookjs/storybook/issues/11554',
			},
		},
	},
} satisfies Meta<typeof Markup>;

export const Empty: StoryObj<typeof Markup> = {
	args: {
		tokens: [],
	},
};

export const Timestamp: StoryObj<typeof Markup> = {
	args: {
		tokens: parse(`Short time: <t:${((): number => Math.floor(Date.now() / 1000))()}:t>
	Long time: <t:${((): number => Math.floor(Date.now() / 1000))()}:T>
	Short date: <t:${((): number => Math.floor(Date.now() / 1000))()}:d>
	Long date: <t:${((): number => Math.floor(Date.now() / 1000))()}:D>
	Full date: <t:${((): number => Math.floor(Date.now() / 1000))()}:f>
	Full date (long): <t:${((): number => Math.floor(Date.now() / 1000))()}:F>
	Relative time from past: <t:${((): number => {
		const date = new Date();
		date.setHours(date.getHours() - 1);
		return Math.floor(date.getTime() / 1000);
	})()}:R>
	Relative to Future: <t:${((): number => {
		const date = new Date();
		date.setHours(date.getHours() + 1);
		return Math.floor(date.getTime() / 1000);
	})()}:R>
	Relative Seconds: <t:${((): number => {
		const date = new Date();
		date.setSeconds(date.getSeconds() - 1);
		return Math.floor(date.getTime() / 1000);
	})()}:R>

`),
	},
};

export const BigEmoji: StoryObj<typeof Markup> = {
	args: {
		tokens: [
			{
				type: 'BIG_EMOJI',
				value: [
					{ type: 'EMOJI', value: { type: 'PLAIN_TEXT', value: 'smile' }, shortCode: 'smile' },
					{ type: 'EMOJI', value: undefined, unicode: '😀' },
					{ type: 'EMOJI', value: { type: 'PLAIN_TEXT', value: 'smile' }, shortCode: 'smile' },
				],
			},
		],
	},
};

export const Paragraph: StoryObj<typeof Markup> = {
	args: {
		tokens: [
			{
				type: 'PARAGRAPH',
				value: [{ type: 'PLAIN_TEXT', value: 'Hello' }],
			},
		],
	},
};

export const Heading: StoryObj<typeof Markup> = {
	args: {
		tokens: [
			{
				type: 'HEADING',
				level: 2,
				value: [{ type: 'PLAIN_TEXT', value: 'Hello' }],
			},
		],
	},
};

export const UnorderedList: StoryObj<typeof Markup> = {
	args: {
		tokens: [
			{
				type: 'UNORDERED_LIST',
				value: [
					{ type: 'LIST_ITEM', value: [{ type: 'PLAIN_TEXT', value: 'Hello' }] },
					{ type: 'LIST_ITEM', value: [{ type: 'PLAIN_TEXT', value: 'Hola' }] },
					{ type: 'LIST_ITEM', value: [{ type: 'PLAIN_TEXT', value: '你好' }] },
				],
			},
		],
	},
};

export const OrderedList: StoryObj<typeof Markup> = {
	args: {
		tokens: [
			{
				type: 'ORDERED_LIST',
				value: [
					{ type: 'LIST_ITEM', value: [{ type: 'PLAIN_TEXT', value: 'Hello' }] },
					{ type: 'LIST_ITEM', value: [{ type: 'PLAIN_TEXT', value: 'Hola' }] },
					{ type: 'LIST_ITEM', value: [{ type: 'PLAIN_TEXT', value: '你好' }] },
				],
			},
		],
	},
};

export const TaskList: StoryObj<typeof Markup> = {
	args: {
		tokens: [
			{
				type: 'TASKS',
				value: [
					{ type: 'TASK', status: true, value: [{ type: 'PLAIN_TEXT', value: 'Chores' }] },
					{ type: 'TASK', status: false, value: [{ type: 'PLAIN_TEXT', value: 'Dishes' }] },
					{ type: 'TASK', status: true, value: [{ type: 'PLAIN_TEXT', value: 'Laundry' }] },
				],
			},
		],
	},
};

export const Blockquote: StoryObj<typeof Markup> = {
	args: {
		tokens: [
			{
				type: 'QUOTE',
				value: [
					{
						type: 'PARAGRAPH',
						value: [{ type: 'PLAIN_TEXT', value: 'Cogito ergo sum.' }],
					},
					{
						type: 'PARAGRAPH',
						value: [{ type: 'PLAIN_TEXT', value: 'Sit amet, consectetur adipiscing elit.' }],
					},
					{
						type: 'PARAGRAPH',
						value: [{ type: 'PLAIN_TEXT', value: 'Donec eget ex euismod, euismod nisi euismod, vulputate nisi.' }],
					},
				],
			},
		],
	},
};

export const Code: StoryObj<typeof Markup> = {
	args: {
		tokens: [
			{
				type: 'CODE',
				value: [{ type: 'CODE_LINE', value: { type: 'PLAIN_TEXT', value: 'const foo = bar;' } }],
				language: undefined,
			},
		],
	},
};

export const CodeWithLanguage: StoryObj<typeof Markup> = {
	args: {
		tokens: [
			{
				type: 'CODE',
				value: [{ type: 'CODE_LINE', value: { type: 'PLAIN_TEXT', value: 'const foo = bar;' } }],
				language: 'javascript',
			},
		],
	},
};

export const CodeWithMermaid: StoryObj<typeof Markup> = {
	args: {
		tokens: [
			{
				type: 'CODE',
				value: [
					{ type: 'CODE_LINE', value: { type: 'PLAIN_TEXT', value: 'flowchart LR' } },
					{ type: 'CODE_LINE', value: { type: 'PLAIN_TEXT', value: '  A[Mensagem] --> B{mermaid?}' } },
					{ type: 'CODE_LINE', value: { type: 'PLAIN_TEXT', value: '  B -->|sim| C[Diagrama]' } },
					{ type: 'CODE_LINE', value: { type: 'PLAIN_TEXT', value: '  B -->|não| D[Bloco de código]' } },
				],
				language: 'mermaid',
			},
		],
	},
};

export const Katex: StoryObj<typeof Markup> = {
	args: {
		tokens: [
			{
				type: 'KATEX',
				value: 'x^2 + y^2 = z^2',
			},
		],
	},
};

export const LineBreak: StoryObj<typeof Markup> = {
	args: {
		tokens: [
			{
				type: 'LINE_BREAK',
				value: undefined,
			},
		],
	},
};

export const HorizontalRule: StoryObj<typeof Markup> = {
	args: {
		tokens: parse('above\n---\nbelow'),
	},
};

export const Table: StoryObj<typeof Markup> = {
	args: {
		tokens: parse(outdent`
		| Name | Status | Score |
		| :--- | :----: | ----: |
		| Alice | **done** | 9.5 |
		| Bob | :smile: | 7 |
		| Carol | [profile](https://rocket.chat) | 12 |
	`),
	},
};

export const Example: StoryObj<{ msg: string }> = {
	render: ({ msg }) => {
		const parseOptions: Options = { katex: { dollarSyntax: true, parenthesisSyntax: true }, colors: true, emoticons: true };

		return <Markup tokens={parse(msg, parseOptions)} />;
	},
	args: {
		msg: outdent`
		:smile:😀:smile:

		Hello, world!

		# Heading 1
		## Heading 2
		### Heading 3
		#### Heading 4

		* Bullet point 1
		* Bullet point 2
		* Bullet point 3

		1. Numbered point 1
		2. Numbered point 2
		3. Numbered point 3

		- [x] Chores
		- [ ] Dishes
		- [x] Laundry

		---

		> Cogito ergo sum.
		> Sit amet, consectetur adipiscing elit.
		> Donec eget ex euismod, euismod nisi euismod, vulputate nisi.

		| Name | Status | Score |
		| :--- | :----: | ----: |
		| Alice | **done** | 9.5 |
		| Bob | :smile: | 7 |

		\`\`\`
		const x = 1;
		\`\`\`

		\`\`\`js
		const x = 1;
		\`\`\`

		\`\`\`invalid
		const x = 1;
		\`\`\`
	`,
	},
};
