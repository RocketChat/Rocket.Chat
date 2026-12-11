import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable, Writable } from 'node:stream';
import { finished, pipeline } from 'node:stream/promises';
import { after, before, beforeEach, describe, it, mock } from 'node:test';

let insertOrUpdateEmoji: typeof import('./insertOrUpdateEmoji').insertOrUpdateEmoji;
let destination: Writable;
let oldFileDeleteError: Error | undefined;
let aliasError: Error | undefined;
let FileSystem: typeof import('../../file/file.server').RocketChatFile.FileSystem;
let GridFS: typeof import('../../file/file.server').RocketChatFile.GridFS;
let gridDestinationExists = false;
let gridUpload: Writable | undefined;
const gridCleanup: unknown[] = [];
const aliasCalls: [string, string[]][] = [];
const events: string[] = [];
const unexpectedCleanupError = (error: unknown): never => {
	throw error;
};

const renameEmoji = () =>
	insertOrUpdateEmoji('admin', {
		_id: 'emoji',
		name: 'new-name',
		aliases: 'first, second',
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
		mock.module('../../../../database/utils', {
			exports: {
				db: {
					collection: (name: string) => ({
						deleteOne: async (filter: unknown) => gridCleanup.push([name, filter]),
						deleteMany: async (filter: unknown) => gridCleanup.push([name, filter]),
					}),
				},
				GridFSBucket: class {
					find() {
						return { limit: () => ({ toArray: async () => (gridDestinationExists ? [{}] : []) }) };
					}

					openUploadStream() {
						return gridUpload;
					}
				},
			},
		});
		mock.module('@rocket.chat/core-services', {
			exports: { api: { broadcast: () => events.push('broadcast') }, ClientSafeError: Error },
		});
		mock.module('@rocket.chat/models', {
			exports: {
				EmojiCustom: {
					findOneByNamesOrAliases: async () => null,
					setName: async () => events.push('renamed'),
					setAliases: async (id: string, aliases: string[]) => {
						aliasCalls.push([id, aliases]);
						events.push('aliases');
						if (aliasError) {
							throw aliasError;
						}
					},
				},
			},
		});
		mock.module('../../../authorization/hasPermission', { exports: { hasPermissionAsync: async () => true } });
		mock.module('../../../logger/system', { exports: { SystemLogger: { warn: () => events.push('warned') } } });
		mock.module('../startup/emoji-custom', {
			exports: {
				RocketChatFileEmojiCustomInstance: {
					getFileWithReadStream: async () => ({ contentType: 'image/png', readStream: Readable.from([Buffer.from('emoji')]) }),
					copyFile: (source: Readable) => pipeline(source, destination),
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
		({ FileSystem, GridFS } = (await import('../../file/file.server')).RocketChatFile);
	});

	after(() => mock.restoreAll());
	beforeEach(() => {
		events.length = 0;
		aliasCalls.length = 0;
		aliasError = undefined;
		oldFileDeleteError = undefined;
		gridDestinationExists = false;
		gridUpload = undefined;
		gridCleanup.length = 0;
	});

	it('finishes writing the image before changing its name or notifying clients', async () => {
		destination = createDestination();
		const writeFinished = finished(destination, { cleanup: true });
		await renameEmoji();
		await writeFinished;
		assert.deepEqual(aliasCalls, [['emoji', ['first', 'second']]]);
		assert.deepEqual(events, ['copied', 'renamed', 'aliases', 'deleted old-name.png', 'broadcast']);
	});

	it('keeps the source image and metadata if writing the new image fails', async () => {
		const writeError = new Error('image write failed');
		destination = createDestination(writeError);
		const writeFinished = finished(destination, { cleanup: true }).catch(() => undefined);
		try {
			await assert.rejects(renameEmoji(), (error) => error === writeError);
		} finally {
			await writeFinished;
		}
		assert.deepEqual(aliasCalls, []);
		assert.deepEqual(events, []);
	});

	it('notifies clients of a completed rename even if old-file cleanup fails', async () => {
		destination = createDestination();
		oldFileDeleteError = new Error('old image could not be removed');
		await renameEmoji();
		assert.deepEqual(events, ['copied', 'renamed', 'aliases', 'warned', 'broadcast']);
	});

	it('keeps both images available if the database rejects the alias update after copying', async () => {
		destination = createDestination();
		aliasError = new Error('database write failed');
		await assert.rejects(renameEmoji(), (error) => error === aliasError);
		assert.deepEqual(events, ['copied', 'renamed', 'aliases']);
	});

	it('removes a partial filesystem copy and preserves the original and an existing destination', async (t) => {
		const directory = await fs.mkdtemp(path.join(tmpdir(), 'emoji-copy-'));
		t.after(() => fs.rm(directory, { recursive: true, force: true }));
		const store = new FileSystem({ absolutePath: directory });
		await fs.writeFile(path.join(directory, 'old.png'), 'original');
		const error = new Error('source read failed');
		const source = Readable.from(
			(async function* () {
				yield Buffer.from('partial');
				await new Promise<void>((resolve) => setImmediate(resolve));
				throw error;
			})(),
		);
		const cleanupErrors: unknown[] = [];
		await assert.rejects(
			store.copyFile(source, 'new.png', 'image/png', (err) => cleanupErrors.push(err)),
			(err) => err === error,
		);
		assert.deepEqual(await fs.readdir(directory), ['old.png']);
		assert.deepEqual(cleanupErrors, []);

		await fs.writeFile(path.join(directory, 'new.png'), 'existing');
		await assert.rejects(store.copyFile(Readable.from(['copy']), 'new.png', 'image/png', unexpectedCleanupError), { code: 'EEXIST' });
		assert.equal(await fs.readFile(path.join(directory, 'new.png'), 'utf8'), 'existing');
		assert.equal(await fs.readFile(path.join(directory, 'old.png'), 'utf8'), 'original');
		assert.deepEqual((await fs.readdir(directory)).sort(), ['new.png', 'old.png']);

		await store.copyFile(Readable.from(['copy']), 'published.png', 'image/png', unexpectedCleanupError);
		assert.equal(await fs.readFile(path.join(directory, 'published.png'), 'utf8'), 'copy');
	});

	it('reports a cleanup failure without replacing the filesystem copy error', async (t) => {
		const directory = await fs.mkdtemp(path.join(tmpdir(), 'emoji-copy-'));
		t.after(() => fs.rm(directory, { recursive: true, force: true }));
		const store = new FileSystem({ absolutePath: directory });
		const copyError = new Error('source read failed');
		const cleanupError = new Error('unlink failed');
		const unlink = t.mock.method(fs, 'unlink', async () => {
			throw cleanupError;
		});
		const cleanupErrors: unknown[] = [];
		try {
			const source = new Readable({
				read() {
					this.destroy(copyError);
				},
			});
			await assert.rejects(
				store.copyFile(source, 'new.png', 'image/png', (err) => cleanupErrors.push(err)),
				(err) => err === copyError,
			);
			assert.deepEqual(cleanupErrors, [cleanupError]);
			assert.equal(unlink.mock.callCount(), 1);
			assert.deepEqual(await fs.readdir(directory), ['new.png']);
		} finally {
			unlink.mock.restore();
		}
	});

	it('cleans up GridFS chunks and records by the failed upload ID and refuses an existing name', async () => {
		const store = new GridFS({ name: 'custom_emoji' });
		const copyError = new Error('writing the GridFS file record failed');
		gridUpload = Object.assign(createDestination(copyError), { id: 'new-upload', chunkSizeBytes: 4 });
		await assert.rejects(
			store.copyFile(Readable.from(['partial']), 'new.png', 'image/png', unexpectedCleanupError),
			(err) => err === copyError,
		);
		assert.deepEqual(gridCleanup, [
			['custom_emoji.files', { _id: 'new-upload' }],
			['custom_emoji.chunks', { files_id: 'new-upload' }],
		]);
		gridCleanup.length = 0;
		gridDestinationExists = true;
		await assert.rejects(store.copyFile(Readable.from(['other']), 'new.png', 'image/png', unexpectedCleanupError), /already exists/);
		assert.deepEqual(gridCleanup, []);
	});

	it('waits for a pending GridFS chunk write before deleting the failed upload', async () => {
		const copyError = new Error('source failed during a GridFS chunk write');
		const source = new Readable({
			read() {
				this.push(Buffer.from('data'));
			},
		});
		gridUpload = Object.assign(
			new Writable({
				write(_chunk, _encoding, callback) {
					source.destroy(copyError);
					setImmediate(() => {
						gridCleanup.push('chunk write completed');
						callback();
					});
				},
			}),
			{ id: 'new-upload', chunkSizeBytes: 4 },
		);
		const store = new GridFS({ name: 'custom_emoji' });
		await assert.rejects(store.copyFile(source, 'new.png', 'image/png', unexpectedCleanupError), (err) => err === copyError);
		assert.deepEqual(gridCleanup.slice(0, 2), ['chunk write completed', ['custom_emoji.files', { _id: 'new-upload' }]]);
	});
});
