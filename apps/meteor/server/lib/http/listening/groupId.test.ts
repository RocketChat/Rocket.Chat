import fs from 'node:fs';
import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';

// what `getent group <name>` prints for groups outside /etc/group, by name or by id
const GETENT_ENTRIES: Record<string, string> = {
	'directory-only-group': 'directory-only-group:*:5000:alice,bob\n',
	'5001': 'numbered-group:*:5001:\n',
};

const getentMissing = Object.assign(new Error('spawnSync getent ENOENT'), { code: 'ENOENT' });
let getentInstalled = true;

const execFileSync = mock.fn((command: string, args: string[]) => {
	if (!getentInstalled) {
		throw getentMissing;
	}
	const entry = command === 'getent' && args[0] === 'group' ? GETENT_ENTRIES[args[1]] : undefined;
	if (entry === undefined) {
		throw Object.assign(new Error('Command failed: getent group'), { status: 2 });
	}
	return entry;
});

describe('groupId', () => {
	let groupIdFromGroupFile: typeof import('./groupId').groupIdFromGroupFile;
	let findGroupId: typeof import('./groupId').findGroupId;

	before(async () => {
		mock.module('node:child_process', { namedExports: { execFileSync } });
		({ groupIdFromGroupFile, findGroupId } = await import('./groupId'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		getentInstalled = true;
		execFileSync.mock.resetCalls();
	});

	describe('groupIdFromGroupFile', () => {
		const contents = ['# comment', 'root:x:0:', 'rocketchat:x:1001:rc,admin', 'rocket:x:1002:', 'emptygid:x::alice', 'badgid:x:abc:alice', 'hugegid:x:99999999999999999999:alice', 'toobiggid:x:4294967296:', 'maxgid:x:4294967295:', 'broken', ''].join('\n');

		it('finds the group by its exact name', () => {
			expect(groupIdFromGroupFile(contents, 'root')).to.equal(0);
			expect(groupIdFromGroupFile(contents, 'rocketchat')).to.equal(1001);
			expect(groupIdFromGroupFile(contents, 'rocket')).to.equal(1002);
		});

		it('finds nothing for a missing group or a line without a group id', () => {
			expect(groupIdFromGroupFile(contents, 'rocke')).to.be.undefined;
			expect(groupIdFromGroupFile(contents, 'broken')).to.be.undefined;
			expect(groupIdFromGroupFile('', 'root')).to.be.undefined;
		});

		it('treats an empty or non-numeric group id as a missing group', () => {
			expect(groupIdFromGroupFile(contents, 'emptygid')).to.be.undefined;
			expect(groupIdFromGroupFile(contents, 'badgid')).to.be.undefined;
		});

		it('treats a group id outside the supported range as a missing group', () => {
			expect(groupIdFromGroupFile(contents, 'hugegid')).to.be.undefined;
			expect(groupIdFromGroupFile(contents, 'toobiggid')).to.be.undefined;
			expect(groupIdFromGroupFile(contents, 'maxgid')).to.equal(4294967295);
		});
	});

	describe('findGroupId', () => {
		it('finds a group of /etc/group without asking getent', () => {
			const entry = fs
				.readFileSync('/etc/group', 'utf8')
				.split('\n')
				.find((line) => /^[^#:]+:[^:]*:\d+:/.test(line));
			const [name, , gid] = entry?.split(':') ?? [];
			expect(findGroupId(name)).to.equal(Number(gid));
			expect(execFileSync.mock.callCount()).to.equal(0);
		});

		it('asks getent for a group outside /etc/group', () => {
			expect(findGroupId('directory-only-group')).to.equal(5000);
			expect(execFileSync.mock.calls.map((call) => call.arguments.slice(0, 2))).to.deep.equal([
				['getent', ['group', 'directory-only-group']],
			]);
		});

		it('takes the id of the entry getent prints for a numeric group id', () => {
			expect(findGroupId('5001')).to.equal(5001);
		});

		it('finds nothing for a group neither knows', () => {
			expect(findGroupId('no-such-group-for-test')).to.be.undefined;
			expect(execFileSync.mock.callCount()).to.equal(1);
		});

		it('finds nothing outside /etc/group when getent is not installed', () => {
			getentInstalled = false;
			expect(findGroupId('directory-only-group')).to.be.undefined;
		});
	});
});
