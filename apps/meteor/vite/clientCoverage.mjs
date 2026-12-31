// Turns the coverage the browser recorded in the UI e2e tests into an Istanbul report, which the coverage tools read.
//
// node vite/clientCoverage.mjs merge <recordings dir> <file>: joins the recordings into one
// node vite/clientCoverage.mjs report <recordings dir> <bundle dir> <file>: needs the bundle the tests ran, with its source maps
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { mergeProcessCovs } from '@bcoe/v8-coverage';
import { convert } from 'ast-v8-to-istanbul';
import libCoverage from 'istanbul-lib-coverage';
import { parseAstAsync } from 'rolldown/parseAst';

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Where the client is built, which the paths in its source maps are relative to.
const buildDir = join(appRoot, 'vite/dist/bundle');

const calledFunction = (node) => {
	if (node?.type === 'AwaitExpression') return calledFunction(node.argument);
	return node?.type === 'CallExpression' && node.callee.type === 'Identifier' ? node.callee.name : '';
};

const callsBundlerHelper = (node) =>
	node?.type === 'SequenceExpression' ? node.expressions.every(callsBundlerHelper) : /^(init_|require_|__)/.test(calledFunction(node));

/** Whether the bundler wrote the statement, to load a module or export a class, and no source has it. */
const isBundlerStatement = (node, type) => {
	if (type !== 'statement') return false;
	if (node.type === 'VariableDeclarator') return node.init?.type === 'ClassExpression' || callsBundlerHelper(node.init);
	if (node.type !== 'ExpressionStatement') return false;
	const { expression } = node;
	const value = expression.type === 'AssignmentExpression' ? expression.right : expression;
	return value.type === 'ClassExpression' || callsBundlerHelper(value);
};

const isAppSource = (file) => file.startsWith(appRoot + sep) && !file.includes(`${sep}node_modules${sep}`) && /\.[cm]?[jt]sx?$/.test(file);

// A dependency's `istanbul ignore file` would leave out the whole chunk it is bundled in. Same length, so offsets hold.
const withoutIgnoreHints = (code) => code.replace(/(istanbul|[cv]8|node:coverage)(?=\s+ignore)/g, (tool) => '_'.repeat(tool.length));

export const mergeRecordings = (dir) =>
	readdirSync(dir)
		.filter((file) => file.endsWith('.json'))
		.reduce((merged, file) => mergeProcessCovs([merged, JSON.parse(readFileSync(join(dir, file), 'utf8'))]), { result: [] });

/** The Istanbul coverage of the app's own sources, named by their absolute path. */
export const toIstanbul = async ({ result }, bundleDir) => {
	const coverage = libCoverage.createCoverageMap({});
	for (const script of result) {
		const chunk = new URL(script.url).pathname.split('/bundle/').pop();
		const file = join(bundleDir, chunk);
		if (!existsSync(file)) throw new Error(`${script.url} is not in ${bundleDir}: the tests ran another build`);
		// Chunks without app code, such as the bundler's runtime, have no map.
		if (!existsSync(`${file}.map`)) continue;

		const code = withoutIgnoreHints(readFileSync(file, 'utf8'));
		const files = await convert({
			code,
			ast: parseAstAsync(code),
			sourceMap: JSON.parse(readFileSync(`${file}.map`, 'utf8')),
			coverage: { ...script, url: pathToFileURL(join(buildDir, chunk)).href },
			ignoreNode: isBundlerStatement,
		});
		for (const [source, { meta: _, ...data }] of Object.entries(files)) {
			if (isAppSource(source)) coverage.addFileCoverage(data);
		}
	}
	return coverage;
};

const write = (file, data) => {
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, JSON.stringify(data));
};

if (import.meta.main) {
	const [command, dir, ...args] = process.argv.slice(2);
	const recordings = mergeRecordings(dir);
	if (!recordings.result.length) throw new Error(`No coverage recorded in ${dir}`);

	if (command === 'merge') {
		write(args[0], recordings);
	} else if (command === 'report') {
		const coverage = await toIstanbul(recordings, args[0]);
		if (!coverage.files().length) throw new Error(`No app source found: ${args[0]} needs its source maps`);
		write(args[1], coverage);
	} else {
		throw new Error(`Unknown command: ${command}`);
	}
}
