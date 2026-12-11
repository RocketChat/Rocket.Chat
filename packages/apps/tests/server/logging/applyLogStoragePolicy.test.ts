import * as assert from 'node:assert';
import { describe, it } from 'node:test';

import { LogMessageSeverity } from '@rocket.chat/apps-engine/definition/accessors';

import type { ILoggerStorageEntry } from '../../../src/server/logging';
import { applyLogStoragePolicy } from '../../../src/server/logging/applyLogStoragePolicy';

describe('applyLogStoragePolicy', () => {
	const logEntry = (severity: LogMessageSeverity) => ({
		severity,
		caller: 'test',
		method: 'executePostMessageSent',
		timestamp: new Date(),
		args: [severity],
	});

	const storageEntry = (...severities: LogMessageSeverity[]): ILoggerStorageEntry => ({
		appId: 'app',
		method: 'executePostMessageSent',
		entries: severities.map(logEntry),
		startTime: new Date(),
		endTime: new Date(),
		totalTime: 0,
		_createdAt: new Date(),
	});

	it('keeps the entry unchanged when no policy is set', () => {
		const entry = storageEntry(LogMessageSeverity.DEBUG, LogMessageSeverity.ERROR);

		assert.strictEqual(applyLogStoragePolicy(entry, undefined), entry);
	});

	it("keeps the entry unchanged under 'all'", () => {
		const entry = storageEntry(LogMessageSeverity.DEBUG, LogMessageSeverity.ERROR);

		assert.strictEqual(applyLogStoragePolicy(entry, 'all'), entry);
	});

	it("keeps only error entries under 'errors'", () => {
		const entry = storageEntry(LogMessageSeverity.DEBUG, LogMessageSeverity.ERROR, LogMessageSeverity.WARNING, LogMessageSeverity.ERROR);

		const result = applyLogStoragePolicy(entry, 'errors');

		assert.deepStrictEqual(
			result?.entries.map(({ severity }) => severity),
			[LogMessageSeverity.ERROR, LogMessageSeverity.ERROR],
		);
		assert.strictEqual(result?.appId, entry.appId);
		assert.strictEqual(entry.entries.length, 4, 'the original entry is not modified');
	});

	it("drops the entry under 'errors' when it has no error entries", () => {
		const entry = storageEntry(LogMessageSeverity.DEBUG, LogMessageSeverity.SUCCESS);

		assert.strictEqual(applyLogStoragePolicy(entry, 'errors'), null);
	});

	it("drops the entry under 'none'", () => {
		const entry = storageEntry(LogMessageSeverity.ERROR);

		assert.strictEqual(applyLogStoragePolicy(entry, 'none'), null);
	});
});
