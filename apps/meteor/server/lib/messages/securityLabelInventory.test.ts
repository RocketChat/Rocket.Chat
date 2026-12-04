import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, it } from 'node:test';

const repo = resolve(__dirname, '../../../../..');
const roots = ['apps/meteor/server', 'apps/meteor/ee/server', 'apps/meteor/lib', 'ee/packages', 'ee/apps', 'packages'];
const skipped = /(^|\/)(node_modules|dist|tests?|__tests__|fixtures)(\/|$)|\.(spec|test|stories)\.[jt]sx?$/;

const sources = (dir: string): string[] =>
	readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		const fromRepo = relative(repo, path);
		if (skipped.test(fromRepo)) {
			return [];
		}
		if (entry.isDirectory()) {
			return sources(path);
		}
		return /\.[jt]sx?$/.test(entry.name) ? [fromRepo] : [];
	});

const filesMatching = (pattern: RegExp): string[] =>
	roots
		.flatMap((root) => sources(join(repo, root)))
		.filter((file) => pattern.test(readFileSync(join(repo, file), 'utf8')))
		.sort();

/**
 * Every new chat message must be labelled by `sendMessage`. The writers listed here create messages another way, each
 * for a reason that keeps it outside the labelling: a new writer must be added here with its reason, or go through
 * `sendMessage`.
 */
const writersOutsideSendMessage: Record<string, string> = {
	'apps/meteor/server/lib/messages/sendMessage.ts': 'labels the message before inserting it',
	'apps/meteor/server/lib/messages/insertMessage.ts': 'imports keep history unlabelled, as before a policy existed',
	'apps/meteor/server/meteor-methods/messages/createDiscussion.ts': 'the discussion notice; rooms with labels cannot have discussions',
	'apps/meteor/server/services/messages/service.ts': 'system messages written by the server, never by a sender',
};

describe('security label send path inventory', () => {
	it('knows every place that writes a new message', () => {
		assert.deepEqual(
			filesMatching(/\bMessages\.(insertOne|insertMany|createWithTypeRoomIdMessageUserAndUnread)\(/),
			Object.keys(writersOutsideSendMessage).sort(),
		);
	});

	it('knows every message model method that inserts', () => {
		const model = readFileSync(join(repo, 'packages/models/src/models/Messages.ts'), 'utf8');
		const inserting = [...model.matchAll(/\n\t(?:async )?(\w+)\([^]*?\n\t}/g)]
			.filter(([body]) => /this\.insert(One|Many)\(/.test(body))
			.map(([, name]) => name)
			.sort();

		// History copies spread the original, so they keep its label.
		assert.deepEqual(inserting, ['cloneAndSaveAsHistoryByRecord', 'createWithTypeRoomIdMessageUserAndUnread']);
	});
});
