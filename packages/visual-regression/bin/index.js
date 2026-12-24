#!/usr/bin/env node
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

import { writeChangesPage } from '../scripts/changes-page.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const toolRoot = path.resolve(__dirname, '..');
const packageDir = process.cwd();

const snapshotsDir = path.join(packageDir, 'test/snapshots');
const resultsFile = path.join(packageDir, 'test-results/results.json');
// Outside of the folders the container writes, which belong to root on Linux.
const changesPage = path.join(packageDir, 'visual-changes.html');

// Lets CI tell a visual change, which a person can approve, from a broken run, which nobody can.
const ONLY_VISUAL_DIFFERENCES = 3;

const args = process.argv.slice(2);
const updateSnapshots = args.includes('--update-snapshots') ? '--update-snapshots' : '';

const runPlaywrightScript = path.join(toolRoot, 'scripts', 'run-playwright-docker.sh');

function hasBaselines() {
	return fs.existsSync(snapshotsDir) && fs.readdirSync(snapshotsDir).some((file) => file.endsWith('.png'));
}

function readResults() {
	return fs.existsSync(resultsFile) ? fs.readFileSync(resultsFile, 'utf-8') : undefined;
}

function classify({ suites, errors }) {
	const specs = suites.flatMap(function collect(suite) {
		return [...suite.specs, ...(suite.suites ?? []).flatMap(collect)];
	});
	const isAnnotated = (spec, type) => spec.tests.some((test) => test.annotations.some((annotation) => annotation.type === type));
	// A test that was interrupted is reported as skipped, and no story is skipped on purpose.
	const unsuccessful = specs.filter((spec) => !spec.ok || spec.tests.some((test) => test.status === 'skipped'));

	return {
		added: specs.filter((spec) => spec.ok && isAnnotated(spec, 'new')),
		changed: unsuccessful.filter((spec) => isAnnotated(spec, 'visual-difference')),
		broken: [
			...unsuccessful.filter((spec) => !isAnnotated(spec, 'visual-difference')),
			...errors.map((error) => ({ title: error.message ?? error.value })),
		],
	};
}

/** Finds the screenshots of a story, given the label to show for each ending of their names. */
function findScreenshots(spec, { config }, labels) {
	// The results have the container's paths. This tool is at the same place of the repository in both.
	const toHostPath = (file) => path.resolve(toolRoot, path.relative(path.dirname(config.rootDir), file));
	const attachments = spec.tests.flatMap((test) => test.results.at(-1).attachments);

	return Object.entries(labels).flatMap(([ending, label]) =>
		attachments.filter(({ name }) => name.endsWith(ending)).map((attachment) => ({ label, file: toHostPath(attachment.path) })),
	);
}

function report(heading, items) {
	if (items.length === 0) {
		return;
	}

	console.log(`\n${heading} (${items.length}):\n${items.map((item) => `  - ${item}`).join('\n')}`);

	if (process.env.GITHUB_STEP_SUMMARY) {
		fs.appendFileSync(
			process.env.GITHUB_STEP_SUMMARY,
			`<details><summary>${heading} (${items.length})</summary>\n\n${items.map((item) => `- ${item}`).join('\n')}\n\n</details>\n\n`,
		);
	}
}

if (updateSnapshots) {
	// Created here because the container would create it owned by root, and `visual-regression-pull` could not replace it.
	fs.mkdirSync(snapshotsDir, { recursive: true });
} else if (!hasBaselines()) {
	console.error(
		`There are no baselines in ${snapshotsDir}, so there is nothing to compare with.\nGet them with \`yarn visual-regression-pull\`, run from ${packageDir}.`,
	);
	process.exit(1);
}

fs.rmSync(changesPage, { force: true });

const previousResults = readResults();
let failed = false;

try {
	execFileSync(
		'yarn',
		[
			'dlx',
			'concurrently',
			'-k',
			'-s',
			'first',
			'-n',
			'SB,TEST',
			`${process.env.CI ? '' : 'yarn run build-storybook && '}yarn dlx http-server storybook-static -s -p 6006`,
			`yarn dlx wait-on tcp:127.0.0.1:6006 && sh ${JSON.stringify(runPlaywrightScript)}${updateSnapshots ? ` ${updateSnapshots}` : ''}`,
		],
		{
			stdio: 'inherit',
			cwd: packageDir,
			env: { ...process.env, PACKAGE_DIR: packageDir },
		},
	);
} catch {
	failed = true;
}

const results = readResults();

// Results identical to the previous run's mean Playwright never got to write its own.
if (!results || results === previousResults) {
	console.error('The visual regression tests did not run to the end.');
	process.exit(1);
}

const parsedResults = JSON.parse(results);
const { added, changed, broken } = classify(parsedResults);
const titlesOf = (specs) => specs.map(({ title }) => title);

report('New stories, with no baseline to compare with', titlesOf(added));
report('Stories that look different from their baseline', titlesOf(changed));
report('Stories that could not be compared', titlesOf(broken));

if (added.length > 0 || changed.length > 0) {
	writeChangesPage(changesPage, [
		{
			heading: 'Stories that look different',
			stories: changed.map((spec) => ({
				title: spec.title,
				screenshots: findScreenshots(spec, parsedResults, { '-expected.png': 'Before', '-actual.png': 'After', '-diff.png': 'Difference' }),
			})),
		},
		{
			heading: 'New stories',
			stories: added.map((spec) => ({ title: spec.title, screenshots: findScreenshots(spec, parsedResults, { '.png': 'New' }) })),
		},
	]);
	console.log(`\nSee the new and changed stories in ${changesPage}`);
}

if (failed) {
	process.exit(changed.length > 0 && broken.length === 0 ? ONLY_VISUAL_DIFFERENCES : 1);
}
