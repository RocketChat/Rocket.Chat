import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { Session } from 'node:inspector/promises';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';
import vm from 'node:vm';

import { expect } from 'chai';

const appRoot = resolve(__dirname, '..');
const url = 'http://localhost:3000/bundle/example.js';
const source = join(appRoot, 'client/example.ts');

const sourceCode = `const used = (value: number) => value + 1;
const unused = (value: number) => {
	return value - 1;
};
used(1);
`;

const record = async (code: string) => {
	const session = new Session();
	session.connect();
	await session.post('Profiler.enable');
	await session.post('Profiler.startPreciseCoverage', { callCount: false, detailed: true });
	vm.runInNewContext(code, {}, { filename: url });
	const { result } = await session.post('Profiler.takePreciseCoverage');
	session.disconnect();
	return { result: result.filter((script) => script.url === url) };
};

describe('client coverage', () => {
	let bundleDir: string;
	let clientCoverage: typeof import('./clientCoverage.mjs');
	let code: string;

	before(async () => {
		clientCoverage = await import('./clientCoverage.mjs');
		const { transform } = await import('rolldown/utils');
		bundleDir = await mkdtemp(join(tmpdir(), 'client-coverage-'));
		const output = await transform(source, sourceCode, { sourcemap: true });
		// What a chunk has besides the source: the bundler's module loading and a dependency that opts out of coverage.
		code = `${output.code}function init_example() {}\ninit_example();\n/* istanbul ignore file */\n`;
		await writeFile(join(bundleDir, 'example.js'), code);
		await writeFile(
			join(bundleDir, 'example.js.map'),
			JSON.stringify({ ...output.map, sources: [relative(join(appRoot, 'vite/dist/bundle'), source)] }),
		);
	});

	after(() => rm(bundleDir, { recursive: true, force: true }));

	it('reports the lines of the source that ran and the ones that did not', async () => {
		const coverage = await clientCoverage.toIstanbul(await record(code), bundleDir);

		expect(coverage.files()).to.deep.equal([source]);
		expect(coverage.fileCoverageFor(source).getLineCoverage()).to.deep.equal({ 1: 1, 2: 1, 3: 0, 5: 1 });
	});

	it('joins what different pages ran', async () => {
		const recordings = await mkdtemp(join(tmpdir(), 'client-coverage-recordings-'));
		try {
			await writeFile(join(recordings, 'a.json'), JSON.stringify(await record(code)));
			await writeFile(join(recordings, 'b.json'), JSON.stringify(await record(`${code}unused(1);`)));

			const coverage = await clientCoverage.toIstanbul(clientCoverage.mergeRecordings(recordings), bundleDir);

			expect(coverage.fileCoverageFor(source).getUncoveredLines()).to.deep.equal([]);
		} finally {
			await rm(recordings, { recursive: true, force: true });
		}
	});

	it('refuses recordings of another build', async () => {
		const recording = { result: [{ scriptId: '1', url: 'http://localhost:3000/bundle/other.js', functions: [] }] };

		const error = await clientCoverage.toIstanbul(recording, bundleDir).catch((error: Error) => error);

		expect(error).to.be.an('error').with.property('message').that.includes('the tests ran another build');
	});
});
