#!/usr/bin/env node
import { execFileSync } from 'child_process';
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { parseArgs } from 'util';

// CI runs this before installing dependencies, so it uses only Node built-ins and `tar`.

const USAGE = `Usage: visual-regression-pull [--package <directory>] [<commit sha>]

Replaces the visual regression baselines of a package with the ones published for a commit.
Without a SHA, uses the merge base with origin/develop, or its nearest ancestor that has baselines.

  --package <directory>          the package, by default the current directory

  VISUAL_BASELINES_TOKEN         token with read access to the image, needed only while it is private
  VISUAL_BASELINES_REGISTRY      default https://ghcr.io
  VISUAL_BASELINES_REPOSITORY    default rocketchat/visual-baselines

Exits with 2 when the commit has no published baselines.`;

const NOT_PUBLISHED = 2;
const MAX_ANCESTORS = 100;
const REQUEST_TIMEOUT_MS = 120_000;

const registry = process.env.VISUAL_BASELINES_REGISTRY || 'https://ghcr.io';
const repository = process.env.VISUAL_BASELINES_REPOSITORY || 'rocketchat/visual-baselines';
const token = process.env.VISUAL_BASELINES_TOKEN;

let authorization;

function accessError({ status }) {
	return new Error(
		status === 401 || status === 403
			? `${registry} denied access to ${repository} (HTTP ${status}). The image doesn't exist yet, or it is private and needs a VISUAL_BASELINES_TOKEN that can read it.`
			: `${registry} answered with HTTP ${status} for ${repository}.`,
	);
}

async function authorize(challenge) {
	const { realm, service, scope } = Object.fromEntries([...challenge.matchAll(/(\w+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
	if (token && [registry, realm].some((url) => new URL(url).protocol !== 'https:')) {
		throw new Error(`VISUAL_BASELINES_TOKEN is only sent over HTTPS, and ${registry} or ${realm} doesn't use it.`);
	}

	const response = await fetch(`${realm}?${new URLSearchParams({ service, scope })}`, {
		headers: token ? { authorization: `Basic ${Buffer.from(`token:${token}`).toString('base64')}` } : {},
		signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
	});

	if (!response.ok) {
		throw accessError(response);
	}

	return `Bearer ${(await response.json()).token}`;
}

/** Reads from the registry, resolving to nothing when what was asked for doesn't exist. */
async function request(resource, headers = {}) {
	const get = () =>
		fetch(`${registry}/v2/${repository}/${resource}`, {
			headers: { ...headers, ...(authorization && { authorization }) },
			signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
		});

	let response = await get();
	const challenge = response.headers.get('www-authenticate');

	if (response.status === 401 && !authorization && challenge) {
		authorization = await authorize(challenge);
		response = await get();
	}

	if (response.status === 404) {
		return undefined;
	}

	if (!response.ok) {
		throw accessError(response);
	}

	return response;
}

async function findPublished(packageName, shas) {
	for (const [distance, sha] of shas.entries()) {
		const response = await request(`manifests/${packageName}-${sha}`, { accept: 'application/vnd.oci.image.manifest.v1+json' });
		if (response) {
			return { sha, distance, manifest: await response.json() };
		}
	}
}

async function download({ layers }) {
	const [{ digest }] = layers;
	const response = await request(`blobs/${digest}`);
	if (!response) {
		throw new Error(`The registry no longer has the published file ${digest}.`);
	}

	const archive = Buffer.from(await response.arrayBuffer());
	const actualDigest = `sha256:${createHash('sha256').update(archive).digest('hex')}`;
	if (actualDigest !== digest) {
		throw new Error(`The downloaded baselines are corrupt: expected ${digest}, got ${actualDigest}.`);
	}

	return archive;
}

/** Puts the archived snapshots in place of the current ones, which are deleted only after that. */
function replaceSnapshots(packageDir, archive) {
	const testDir = path.join(packageDir, 'test');
	const snapshotsDir = path.join(testDir, 'snapshots');

	fs.mkdirSync(testDir, { recursive: true });
	const stagingDir = fs.mkdtempSync(path.join(testDir, 'snapshots-'));
	const previousDir = `${stagingDir}-previous`;

	try {
		execFileSync('tar', ['-xzf', '-', '-C', stagingDir], { input: archive });

		const count = fs.readdirSync(stagingDir).filter((file) => file.endsWith('.png')).length;
		if (count === 0) {
			throw new Error('The published file has no snapshots in it.');
		}

		const hasPrevious = fs.existsSync(snapshotsDir);
		if (hasPrevious) {
			fs.renameSync(snapshotsDir, previousDir);
		}

		try {
			fs.renameSync(stagingDir, snapshotsDir);
		} catch (error) {
			if (hasPrevious) {
				fs.renameSync(previousDir, snapshotsDir);
			}
			throw error;
		}

		try {
			fs.rmSync(previousDir, { recursive: true, force: true });
		} catch (error) {
			console.warn(`Warning: the old baselines could not be deleted from ${previousDir}: ${error.message}`);
		}

		return count;
	} finally {
		fs.rmSync(stagingDir, { recursive: true, force: true });
	}
}

/** The commits whose baselines suit the working tree, best first. */
function listLocalBases(cwd) {
	const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf-8' }).trim();
	const mergeBase = git('merge-base', 'HEAD', 'origin/develop');
	return git('rev-list', '--first-parent', `--max-count=${MAX_ANCESTORS}`, mergeBase).split('\n');
}

async function main() {
	const { values, positionals } = parseArgs({
		allowPositionals: true,
		options: { package: { type: 'string', default: process.cwd() }, help: { type: 'boolean', short: 'h' } },
	});

	if (values.help) {
		console.log(USAGE);
		return 0;
	}

	const [sha] = positionals;
	if (positionals.length > 1 || (sha !== undefined && !/^[0-9a-f]{40}$/.test(sha))) {
		throw new Error(`Expected at most one commit, as a full 40-character SHA.\n\n${USAGE}`);
	}

	const packageDir = path.resolve(values.package);
	const packageName = JSON.parse(fs.readFileSync(path.join(packageDir, 'package.json'), 'utf-8')).name.replace(/^@[^/]+\//, '');

	const published = await findPublished(packageName, sha ? [sha] : listLocalBases(packageDir));

	if (!published) {
		console.error(
			sha
				? `No ${packageName} baselines are published for ${sha}.`
				: `No ${packageName} baselines are published for the last ${MAX_ANCESTORS} commits before this branch. Fetch origin/develop, or render them with \`visual-regression --update-snapshots\` on the commit to compare with.`,
		);
		return NOT_PUBLISHED;
	}

	if (published.distance > 0) {
		console.warn(
			`Warning: the commit this branch started from has no published baselines. Using an ancestor, ${published.distance} commit(s) older: differences may come from the commits in between.`,
		);
	}

	const count = replaceSnapshots(packageDir, await download(published.manifest));
	console.log(`Pulled ${count} ${packageName} baselines of ${published.sha}.`);
	return 0;
}

try {
	process.exitCode = await main();
} catch (error) {
	console.error(error.cause ? `${error.message}: ${error.cause.message || error.cause.code}` : error.message);
	process.exitCode = 1;
}
