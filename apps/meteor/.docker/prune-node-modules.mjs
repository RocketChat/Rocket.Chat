// Leaves in node_modules only the packages the server bundle loads at runtime (dist/server/externals.json) and what
// they depend on. The bundle loads its optional packages only when they are installed.
import { existsSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

const [appRoot] = process.argv.slice(2);
const { required, optional } = JSON.parse(readFileSync(join(appRoot, 'dist/server/externals.json'), 'utf8'));

const findPackage = (name, from) => {
	for (let dir = from; ; dir = dirname(dir)) {
		const candidate = join(dir, 'node_modules', name);
		if (existsSync(join(candidate, 'package.json'))) return realpathSync(candidate);
		if (dirname(dir) === dir) return undefined;
	}
};

const kept = new Set();
const keep = (dir) => {
	if (!dir || kept.has(dir)) return;
	kept.add(dir);
	const {
		dependencies = {},
		optionalDependencies = {},
		peerDependencies = {},
	} = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
	for (const name of Object.keys({ ...dependencies, ...optionalDependencies, ...peerDependencies })) keep(findPackage(name, dir));
};
for (const name of required) {
	const dir = findPackage(name, appRoot);
	if (!dir) throw new Error(`${name} is not installed`);
	keep(dir);
}
for (const name of optional) keep(findPackage(name, appRoot));

let removed = 0;
const prune = (modulesDir) => {
	if (!existsSync(modulesDir)) return;
	for (const entry of readdirSync(modulesDir)) {
		if (entry.startsWith('.')) continue;
		const path = join(modulesDir, entry);
		if (entry.startsWith('@')) {
			prune(path);
			continue;
		}
		const real = realpathSync(path);
		if (kept.has(real)) {
			prune(join(path, 'node_modules'));
			continue;
		}
		rmSync(path, { recursive: true, force: true });
		removed++;
	}
};
const workspaceRoot = join(appRoot, '../..');
prune(join(workspaceRoot, 'node_modules'));
prune(join(appRoot, 'node_modules'));
console.log(`kept ${kept.size} packages, removed ${removed}`);
