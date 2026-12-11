import { EventEmitter, once } from 'node:events';
import * as fs from 'node:fs';
import type { ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';

import type { fileBody as FileBody } from './fileBody';

describe('fileBody', () => {
	const content = Buffer.alloc(256 * 1024, 7);
	const opened: fs.ReadStream[] = [];
	const errors: unknown[] = [];
	let fileBody: typeof FileBody;
	let dir: string;
	let file: string;

	before(async () => {
		dir = fs.mkdtempSync(path.join(tmpdir(), 'file-body-'));
		file = path.join(dir, 'file.bin');
		fs.writeFileSync(file, content);

		const createReadStream = (target: string) => {
			const stream = fs.createReadStream(target);
			opened.push(stream);
			return stream;
		};
		mock.module('node:fs', { exports: { createReadStream } });
		({ fileBody } = await import('./fileBody'));
	});

	after(() => {
		mock.restoreAll();
		fs.rmSync(dir, { recursive: true, force: true });
	});

	beforeEach(() => {
		opened.length = 0;
		errors.length = 0;
	});

	const response = () => {
		const outgoing = Object.assign(new EventEmitter(), { destroyed: false });
		const clientGoes = () => {
			outgoing.destroyed = true;
			outgoing.emit('close');
		};
		return { outgoing: outgoing as unknown as ServerResponse, clientGoes };
	};

	const onError = (err: unknown) => errors.push(err);

	const fileClosed = async () => {
		const [stream] = opened;
		if (!stream.closed) {
			await once(stream, 'close');
		}
	};

	it('sends the whole file, then closes it', async () => {
		const { outgoing } = response();

		const chunks: Uint8Array[] = [];
		for await (const chunk of fileBody(file, outgoing, onError)) {
			chunks.push(chunk);
		}
		await fileClosed();

		expect(Buffer.concat(chunks).equals(content)).to.equal(true);
		expect(errors).to.have.lengthOf(0);
	});

	it('sends nothing to a client that had already gone, and closes the file', async () => {
		const { outgoing, clientGoes } = response();
		clientGoes();

		const reader = fileBody(file, outgoing, onError).getReader();
		await fileClosed();

		expect(await reader.read()).to.have.property('done', true);
		expect(errors).to.have.lengthOf(0);
	});

	it('closes the file of a client that goes before the body is read', async () => {
		const { outgoing, clientGoes } = response();

		const reader = fileBody(file, outgoing, onError).getReader();
		clientGoes();
		await fileClosed();

		expect(await reader.read()).to.have.property('done', true);
		expect(errors).to.have.lengthOf(0);
	});

	it('closes the file when the rest of the body is not wanted', async () => {
		const { outgoing } = response();

		const reader = fileBody(file, outgoing, onError).getReader();
		await reader.read();
		await reader.cancel();
		await fileClosed();

		expect(errors).to.have.lengthOf(0);
	});

	it('tells of a file that cannot be read', async () => {
		const { outgoing } = response();

		const reader = fileBody(path.join(dir, 'missing.bin'), outgoing, onError).getReader();
		const failure = await reader.read().then(
			() => undefined,
			(err: NodeJS.ErrnoException) => err,
		);

		expect(failure).to.have.property('code', 'ENOENT');
		expect(errors).to.have.lengthOf(1);
	});
});
