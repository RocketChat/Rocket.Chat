import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { getMessageUrlRegex } from './getMessageUrlRegex';

describe('getMessageUrlRegex', () => {
	it('keeps apostrophes inside a preview URL path', () => {
		const url = "https://en.wikipedia.org/wiki/Devil's_advocate";
		assert.deepEqual(`Read ${url} for details`.match(getMessageUrlRegex()), [url]);
	});

	it('keeps multiple apostrophes and the following query and fragment', () => {
		const url = "https://example.org/rock'n'roll?lang=en#history";
		assert.deepEqual(url.match(getMessageUrlRegex()), [url]);
	});

	it('keeps consecutive apostrophes and apostrophes before a slash inside quoted links', () => {
		const first = "https://example.org/O''Brien";
		const second = "https://example.org/a'/b";
		assert.deepEqual(`'${first}' and '${second}'`.match(getMessageUrlRegex()), [first, second]);
	});

	it('excludes surrounding quotes from links in the same message', () => {
		const first = "https://example.org/O'Brien";
		const second = 'https://example.org/path';
		assert.deepEqual(`'${first}' and '${second}'`.match(getMessageUrlRegex()), [first, second]);
	});

	it('keeps the parenthesized part of a Wikipedia path but excludes surrounding parentheses', () => {
		const url = 'https://en.wikipedia.org/wiki/Spanner_(database)';
		assert.deepEqual(`See (${url})`.match(getMessageUrlRegex()), [url]);
	});

	it('keeps repeated parenthesized segments and a message query', () => {
		const url = "https://example.org/O'Brien_(film)/part_(2)?msg=abc123";
		assert.deepEqual(url.match(getMessageUrlRegex()), [url]);
	});

	it('stops before an unmatched parenthesis without swallowing the next URL', () => {
		const first = 'https://example.org/path';
		const second = 'https://example.org/next';
		assert.deepEqual(`${first}(unfinished ${second})`.match(getMessageUrlRegex()), [first, second]);
	});

	it('preserves encoded apostrophes and message permalinks', () => {
		const url = 'https://example.org/channel/O%27Brien?msg=abc123';
		assert.deepEqual(url.match(getMessageUrlRegex()), [url]);
	});
});
