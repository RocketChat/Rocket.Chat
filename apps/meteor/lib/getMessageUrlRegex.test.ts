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

	it('excludes surrounding quotes from links in the same message', () => {
		const first = "https://example.org/O'Brien";
		const second = 'https://example.org/path';
		assert.deepEqual(`'${first}' and '${second}'`.match(getMessageUrlRegex()), [first, second]);
	});

	it('preserves encoded apostrophes and message permalinks', () => {
		const url = 'https://example.org/channel/O%27Brien?msg=abc123';
		assert.deepEqual(url.match(getMessageUrlRegex()), [url]);
	});
});
