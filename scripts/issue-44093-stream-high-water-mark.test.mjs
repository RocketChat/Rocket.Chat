import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const patchPath = new URL('../.yarn/patches/@bundled-es-modules-glob-npm-13.0.6-secure-glob.patch', import.meta.url);
const patch = readFileSync(patchPath, 'utf8');

const extractWriteOrBuffer = () => {
	const lines = patch.split('\n');
	const start = lines.findIndex((line) => line.startsWith('+  function writeOrBuffer('));
	const end = lines.findIndex((line, index) => index > start && line.startsWith('+  function doWrite('));

	assert.notEqual(start, -1, 'writeOrBuffer must exist in the dependency patch');
	assert.notEqual(end, -1, 'writeOrBuffer must end before doWrite in the dependency patch');

	const source = lines
		.slice(start, end)
		.map((line) => {
			assert.ok(line.startsWith('+'), 'writeOrBuffer must be added by the dependency patch');
			return line.slice(1);
		})
		.join('\n');

	return new Function(`return (${source.trim()})`)();
};

const createHarness = (write) => {
	const events = [];
	const state = {
		allBuffers: true,
		allNoop: true,
		buffered: [],
		corked: 0,
		constructed: true,
		destroyed: false,
		ending: false,
		errored: null,
		highWaterMark: 0,
		length: 0,
		needDrain: false,
		objectMode: false,
		sync: false,
		writecb: null,
		writelen: 0,
		writing: false,
	};
	const stream = {
		_writableState: state,
		destroyed: false,
		emit(event) {
			events.push(event);
		},
		_write(chunk, encoding, callback) {
			write(callback);
		},
	};

	state.onwrite = () => {
		const callback = state.writecb;
		const wasSynchronous = state.sync;
		state.writing = false;
		state.writecb = null;
		state.length -= state.writelen;
		state.writelen = 0;

		const afterWrite = () => {
			if (!state.ending && !stream.destroyed && state.length === 0 && state.needDrain) {
				state.needDrain = false;
				stream.emit('drain');
			}

			callback();
		};

		if (wasSynchronous) queueMicrotask(afterWrite);
		else afterWrite();
	};

	return { events, state, stream };
};

test('does not request drain when a zero-HWM synchronous write completes immediately', async () => {
	const writeOrBuffer = extractWriteOrBuffer();
	const { events, state, stream } = createHarness((callback) => callback());

	assert.equal(writeOrBuffer(stream, state, Buffer.from('chunk'), 'buffer', () => {}), true);
	assert.equal(state.needDrain, false);

	await new Promise(setImmediate);
	assert.deepEqual(events, []);
});

test('requests drain when a zero-HWM asynchronous write is still pending', () => {
	const writeOrBuffer = extractWriteOrBuffer();
	let completeWrite;
	const { events, state, stream } = createHarness((callback) => {
		completeWrite = callback;
	});

	assert.equal(writeOrBuffer(stream, state, Buffer.from('chunk'), 'buffer', () => {}), false);
	assert.equal(state.needDrain, true);
	assert.deepEqual(events, []);

	completeWrite();

	assert.equal(state.needDrain, false);
	assert.deepEqual(events, ['drain']);
});
