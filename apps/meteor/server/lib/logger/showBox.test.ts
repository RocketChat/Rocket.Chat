import assert from 'node:assert/strict';
import { it } from 'node:test';

import { formatBox } from './formatBox.mjs';

it('keeps the server banner within the available log width without dropping text', () => {
	const lines = formatBox('SERVER RUNNING', '0123456789abcdefghijkl', 24);

	assert.equal(lines[0], '+----------------------+');
	assert.ok(lines.every((line) => line.length === 24));
	assert.ok(lines.includes('|  0123456789abcdefgh  |'));
	assert.ok(lines.includes('|  ijkl                |'));
});
