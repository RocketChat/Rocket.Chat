import { execFileSync } from 'node:child_process';
import { globSync, mkdtempDisposableSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { parse } from 'acorn';
import { list } from 'tar';

const sdkPackages = new Set(['@rocket.chat/apps-engine', '@rocket.chat/ddp-client', '@rocket.chat/media-signaling']);

// Measure the newest syntax required by any file, starting at ES2015 for modules.
function syntaxLevel(files) {
	let edition = 2015;
	for (const [path, code] of files) {
		while (true) {
			try {
				parse(code, { ecmaVersion: edition, sourceType: path.endsWith('.cjs') ? 'script' : 'module', allowHashBang: true });
				break;
			} catch (error) {
				if (!(error instanceof SyntaxError) || edition === 2026) {
					throw new Error(`${path}: ${error.message}`, { cause: error });
				}
				edition++;
			}
		}
	}
	return files.length ? edition : null;
}

async function measure(specs) {
	using dir = mkdtempDisposableSync(join(tmpdir(), 'public-js-'));
	const packed = JSON.parse(
		execFileSync('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', dir.path, ...specs], {
			encoding: 'utf8',
			maxBuffer: 16 * 1024 * 1024,
		}),
	);
	const results = new Map();
	for (const { name, version, filename } of packed) {
		const files = [];
		await list({
			file: join(dir.path, filename),
			onReadEntry(entry) {
				if (entry.type === 'File' && /\.[cm]?js$/.test(entry.path)) {
					files.push(entry.concat().then((bytes) => [`${name}/${entry.path}`, bytes.toString()]));
				}
			},
		});
		results.set(name, { version, edition: syntaxLevel(await Promise.all(files)), count: files.length });
	}
	return results;
}

const packages = new Map();
for (const file of globSync('packages/*/package.json').sort()) {
	const pkg = JSON.parse(readFileSync(file, 'utf8'));
	if (!pkg.private) {
		packages.set(pkg.name, `./${dirname(file)}`);
	}
}

const local = await measure([...packages.values()]);
const published = await measure([...packages.keys()].map((name) => `${name}@latest`));
const label = (edition) => (edition ? `ES${edition}` : 'no JS');
let increases = 0;
for (const [name, dir] of packages) {
	const before = published.get(name);
	const after = local.get(name);
	const raised = before.edition && after.edition > before.edition;
	if (raised) increases++;
	console.log(`${name}@${before.version}  ${label(before.edition)} → ${label(after.edition)}  (${after.count} local)${raised ? ' ↑' : ''}`);
	if (!after.count && name !== '@rocket.chat/fuselage-tokens' && name !== '@rocket.chat/livechat') {
		throw new Error(`No JavaScript found for ${name}. Build the public packages first.`);
	}
	if (sdkPackages.has(name) && after.edition > 2021) {
		console.error(`${name} exceeds its ES2021 syntax target.`);
		process.exitCode = 1;
	}
	// The server distributes Livechat separately from its version-only npm package.
	if (name === '@rocket.chat/livechat') {
		const files = globSync('dist/**/*.{js,mjs,cjs}', { cwd: dir }).map((path) => [path, readFileSync(join(dir, path), 'utf8')]);
		if (!files.length) throw new Error('Build Livechat before checking its JavaScript.');
		console.log(`  Livechat server bundle  ${label(syntaxLevel(files))}  (${files.length} files)`);
	}
}
console.log(`${packages.size} packages compared with npm latest. ${increases} require newer syntax.`);
