import assert from 'node:assert/strict';
import { Readable, Writable } from 'node:stream';
import { finished } from 'node:stream/promises';
import { after, before, describe, it, mock } from 'node:test';

let insertOrUpdateEmoji: typeof import('./insertOrUpdateEmoji').insertOrUpdateEmoji;
let destination: Writable;
let oldFileDeleteError: Error | undefined;
const events: string[] = [];

const renameEmoji = () =>
	insertOrUpdateEmoji('admin', {
		_id: 'emoji',
		name: 'new-name',
		extension: 'png',
		previousName: 'old-name',
		previousExtension: 'png',
	});

const createDestination = (error?: Error) => {
	const stream = new Writable({
		write(_chunk, _encoding, callback) {
			callback();
		},
		final(callback) {
			setImmediate(() => {
				if (!error) {
					events.push('copied');
				}
				callback(error);
			});
		},
	});
	stream.on('close', () => stream.emit('end'));
	return stream;
};

describe('renaming a custom emoji without uploading a file', () => {
	before(async () => {
		mock.module('@rocket.chat/core-services', {
			exports: { api: { broadcast: () => events.push('broadcast') }, ClientSafeError: Error },
		});
		mock.module('@rocket.chat/models', {
			exports: {
				EmojiCustom: {
					findOneByNamesOrAliases: async () => null,
					setName: async () => events.push('renamed'),
					setAliases: async () => undefined,
				},
			},
		});
		mock.module('../../../authorization/hasPermission', { exports: { hasPermissionAsync: async () => true } });
		mock.module('../../../logger/system', { exports: { SystemLogger: { warn: () => events.push('warned') } } });
		mock.module('../startup/emoji-custom', {
			exports: {
				RocketChatFileEmojiCustomInstance: {
					getFileWithReadStream: async () => ({ contentType: 'image/png', readStream: Readable.from([Buffer.from('emoji')]) }),
					createWriteStream: () => destination,
					deleteFile: async (name: string) => {
						if (name === 'old-name.png' && oldFileDeleteError) {
							throw oldFileDeleteError;
						}
						events.push(`deleted ${name}`);
					},
				},
			},
		});
		({ insertOrUpdateEmoji } = await import('./insertOrUpdateEmoji'));
	});

	after(() => mock.restoreAll());

	it('finishes writing the image before changing its name or notifying clients', async () => {
		events.length = 0;
		destination = createDestination();
		const writeFinished = finished(destination, { cleanup: true });
		await renameEmoji();
		await writeFinished;
		assert.deepEqual(events, ['deleted new-name.png', 'copied', 'renamed', 'deleted old-name.png', 'broadcast']);
	});

	it('keeps the source image and metadata if writing the new image fails', async () => {
		events.length = 0;
		const writeError = new Error('image write failed');
		destination = createDestination(writeError);
		const writeFinished = finished(destination, { cleanup: true }).catch(() => undefined);
		try {
			await assert.rejects(renameEmoji(), writeError);
		} finally {
			await writeFinished;
		}
		assert.deepEqual(events, ['deleted new-name.png']);
	});

	it('notifies clients of a completed rename even if old-file cleanup fails', async () => {
		events.length = 0;
		destination = createDestination();
		oldFileDeleteError = new Error('old image could not be removed');
		try {
			await renameEmoji();
		} finally {
			oldFileDeleteError = undefined;
		}
		assert.deepEqual(events, ['deleted new-name.png', 'copied', 'renamed', 'warned', 'broadcast']);
	});
});
