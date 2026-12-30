import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import { it } from 'node:test';
import { stripVTControlCharacters } from 'node:util';

import { createDevLogger, formatLogLine } from './devLog.mjs';

it('reflows an already printed warning on resize without waiting for another log', (t) => {
	t.mock.property(process, 'env', { ...process.env, TERM: 'xterm' });
	const terminal = Object.assign(new PassThrough(), { columns: 80, rows: 24, isTTY: true });
	const log = createDevLogger(terminal);
	log('Server', 'DeprecationWarning: use the new API');
	terminal.read();

	terminal.columns = 30;
	terminal.emit('resize');
	assert.equal(stripVTControlCharacters(String(terminal.read())).trimStart(), 'Server │ DeprecationWarning:\n         │ use the new API\n');

	terminal.columns = 80;
	terminal.emit('resize');
	assert.equal(stripVTControlCharacters(String(terminal.read())).trimStart(), 'Server │ DeprecationWarning: use the new API\n');
});

it('redraws the server box at the new width, leaving redirected errors out of the terminal', (t) => {
	t.mock.property(process, 'env', { ...process.env, TERM: 'xterm' });
	const terminal = Object.assign(new PassThrough(), { columns: 80, rows: 24, isTTY: true });
	const errors = new PassThrough();
	const log = createDevLogger(terminal);
	log('Server', { title: 'SERVER RUNNING', message: '0123456789abcdefghijkl', color: 'green' });
	log('Server', 'redirected error', errors);
	terminal.read();
	errors.read();

	terminal.columns = 35;
	terminal.emit('resize');
	const box = stripVTControlCharacters(String(terminal.read())).replace(/^\r/, '').trimEnd().split('\n');
	assert.equal(box[1], '  Server │ |    SERVER RUNNING    |');
	assert.equal(box.at(-1), '  Server │ +----------------------+');
	assert.ok(box.every((line) => line.length === 35));
	assert.equal(errors.read(), null);
});

it('does not replay terminal commands or overwrite the screen above the last log', (t) => {
	t.mock.property(process, 'env', { ...process.env, TERM: 'xterm' });
	const terminal = Object.assign(new PassThrough(), { columns: 80, rows: 24, isTTY: true });
	const log = createDevLogger(terminal);
	log('UI', '\x1b[2J');
	log('Server', 'listening');
	terminal.read();
	terminal.read();
	terminal.emit('resize');
	const redraw = String(terminal.read());
	assert.ok(redraw.includes('\x1b[1A'));
	assert.ok(!redraw.includes('\x1b[2J'));
	assert.match(redraw, /listening/);
});

it('keeps long colored messages inside the source column after a terminal resize', () => {
	const terminal = Object.assign(new PassThrough(), { columns: 30 });
	const message = '\x1b[33mDeprecationWarning: use the new API\x1b[39m';
	const render = () => stripVTControlCharacters(formatLogLine('Server', message, terminal));

	assert.equal(render(), '  Server │ DeprecationWarning:\n         │ use the new API\n');
	terminal.columns = 80;
	assert.equal(render(), '  Server │ DeprecationWarning: use the new API\n');
});

it('wraps unbroken identifiers in a terminal and leaves redirected output intact', () => {
	const message = '0123456789abcdef';
	const render = (stream: PassThrough) => stripVTControlCharacters(formatLogLine('UI', message, stream));
	assert.equal(render(Object.assign(new PassThrough(), { columns: 19 })), '      UI │ 01234567\n         │ 89abcdef\n');
	assert.equal(render(new PassThrough()), '      UI │ 0123456789abcdef\n');
});
