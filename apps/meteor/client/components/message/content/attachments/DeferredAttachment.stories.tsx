import { AttachmentContext } from '@rocket.chat/ui-contexts';
import type { Meta, StoryObj } from '@storybook/react';
import { userEvent, within } from 'storybook/test';

import type { DeferredFile } from '../../../../lib/deferredFile';
import DeferredAttachment from './DeferredAttachment';

const never = () => new Promise<never>(() => undefined);
const fail = () => Promise.reject(new Error('unreachable'));

const drawImage = async () => {
	const canvas = new OffscreenCanvas(640, 360);
	const context = canvas.getContext('2d');
	if (!context) throw new Error('No canvas');
	context.fillStyle = 'teal';
	context.fillRect(0, 0, 640, 360);
	context.fillStyle = 'white';
	context.fillRect(40, 40, 560, 280);
	return canvas.convertToBlob({ type: 'image/png' });
};

const file = (fields: Partial<DeferredFile>): DeferredFile => ({
	key: 'story',
	kind: 'file',
	type: 'application/pdf',
	open: never,
	...fields,
});

/** A file that has to be downloaded, verified and decrypted before it has a URL. */
const meta = {
	component: DeferredAttachment,
	args: {
		file: file({}),
		attachment: {
			type: 'file',
			title: 'notes.pdf',
			size: 48213,
			descriptionMd: [{ type: 'PARAGRAPH', value: [{ type: 'PLAIN_TEXT', value: 'Notes of the meeting' }] }],
			deferred: file({}),
		},
	},
	decorators: [
		(Story, { parameters }) => (
			<AttachmentContext.Provider
				value={{
					getURL: (url) => url,
					dimensions: { width: 360, height: 360 },
					collapsedByDefault: false,
					autoLoadEmbedMedias: Boolean(parameters.autoLoad),
				}}
			>
				<Story />
			</AttachmentContext.Provider>
		),
	],
} satisfies Meta<typeof DeferredAttachment>;

export default meta;

type Story = StoryObj<typeof meta>;

const press: Story['play'] = async ({ canvasElement }) => {
	await userEvent.click(await within(canvasElement).findByRole('button', { name: 'Open' }));
};

export const Closed: Story = {};

export const Opening: Story = { play: press };

export const Failed: Story = { args: { file: file({ open: fail }) }, play: press };

export const OpenedFile: Story = { args: { file: file({ open: async () => new Blob(['pdf']) }) }, play: press };

export const OpenedImage: Story = {
	args: {
		file: file({ kind: 'image', type: 'image/png', open: drawImage }),
		attachment: { type: 'file', title: 'photo.png', size: 48213, deferred: file({}) },
	},
	parameters: { autoLoad: true },
};
