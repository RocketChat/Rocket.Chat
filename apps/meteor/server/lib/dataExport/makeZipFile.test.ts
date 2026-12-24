import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';

import { expect } from 'chai';

import { makeZipFile } from './makeZipFile';

describe('makeZipFile', () => {
	it('should zip a folder into the target file', async () => {
		const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'zip-source-'));
		fs.writeFileSync(path.join(folder, 'user.json'), '{}');
		const target = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'zip-target-')), 'export.zip');

		await makeZipFile(folder, target);

		expect(fs.readFileSync(target).includes('user.json')).to.be.true;
	});

	it('should reject when the target file cannot be written', async () => {
		const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'zip-source-'));

		let error: NodeJS.ErrnoException | undefined;
		try {
			await makeZipFile(folder, '/nonexistent/rocketchat-export/export.zip');
		} catch (e) {
			error = e as NodeJS.ErrnoException;
		}

		expect(error?.code).to.equal('ENOENT');
	});
});
