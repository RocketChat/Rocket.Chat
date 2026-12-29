import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { join, sep } from 'node:path';

const TSC_ONLY_STEP = /^(rm -rf dist|tsc( -p \S+)?)$/;

const buildSteps = (scripts, command) =>
	command
		.split('&&')
		.map((step) => step.trim())
		.filter(Boolean)
		.flatMap((step) =>
			step.startsWith('run-s ')
				? step
						.slice('run-s '.length)
						.trim()
						.split(/\s+/)
						.flatMap((name) => buildSteps(scripts, scripts[name] ?? 'unknown'))
				: [step],
		);

/**
 * The directories, ending in a separator, of the workspace packages built by `tsc` alone: their `src` is what runs, so
 * the server can run it in development instead of their `dist`.
 */
export const sourcePackageRoots = (workspaceRoot) =>
	['packages', 'ee/packages'].flatMap((parent) =>
		readdirSync(join(workspaceRoot, parent)).flatMap((dir) => {
			const root = join(workspaceRoot, parent, dir);
			let scripts;
			try {
				({ scripts = {} } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')));
			} catch {
				return [];
			}
			const steps = buildSteps(scripts, scripts.build ?? '');
			return steps.length && steps.every((step) => TSC_ONLY_STEP.test(step)) && existsSync(join(root, 'src'))
				? [`${realpathSync(root)}${sep}`]
				: [];
		}),
	);
