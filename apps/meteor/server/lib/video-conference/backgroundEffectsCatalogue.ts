import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { installedRequire } from '../installedRequire';
import { SystemLogger } from '../logger/system';

export const BACKGROUND_EFFECTS_MOUNT_PATH = '/video-conference/background-effects';

const RUNTIME_FILES = new Map(
	Object.entries({
		'vision_wasm_internal.js': 'text/javascript',
		'vision_wasm_internal.wasm': 'application/wasm',
		'vision_wasm_nosimd_internal.js': 'text/javascript',
		'vision_wasm_nosimd_internal.wasm': 'application/wasm',
	}),
);

type Served = { file: string; contentType: string };

export type BackgroundEffectsManifest = { runtime: string; model: string; presets: { id: string; path: string }[] };

type Catalogue = {
	/** Every servable path below the mount path, each carrying the version of what it serves. */
	files: Map<string, Served>;
	/** The same files as the clients are told of them: each path from the site's root. */
	manifest: BackgroundEffectsManifest;
};

const shortHash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex').slice(0, 16);

const fromSiteRoot = (servedPath: string) => `${BACKGROUND_EFFECTS_MOUNT_PATH}${servedPath}`.slice(1);

const reportedMissing = new Set<string>();

export const reportMissingBackgroundEffectsFile = (what: string, err?: unknown) => {
	if (reportedMissing.has(what)) {
		return;
	}
	reportedMissing.add(what);
	SystemLogger.error({ msg: 'A background effects file is missing from the installation', file: what, err });
};

const buildCatalogue = async (): Promise<Catalogue> => {
	const files = new Map<string, Served>();

	const tasksVisionMain = installedRequire.resolve('@mediapipe/tasks-vision');
	const runtimeDir = path.join(path.dirname(tasksVisionMain), 'wasm');
	const { version: runtimeVersion } = JSON.parse(await readFile(path.join(path.dirname(tasksVisionMain), 'package.json'), 'utf8'));
	for (const [name, contentType] of RUNTIME_FILES) {
		files.set(`/runtime/${runtimeVersion}/${name}`, { file: path.join(runtimeDir, name), contentType });
	}

	const assets: typeof import('@rocket.chat/background-effects-assets') = installedRequire('@rocket.chat/background-effects-assets');
	const modelPath = `/model/${assets.model.sha256.slice(0, 16)}/${assets.model.name}`;
	files.set(modelPath, { file: assets.model.file, contentType: 'application/octet-stream' });

	const presets = [];
	for (const preset of assets.presets) {
		const bytes = await readFile(preset.file).catch((err) => reportMissingBackgroundEffectsFile(preset.file, err));
		if (!bytes) {
			continue;
		}
		const presetPath = `/presets/${shortHash(bytes)}/${path.basename(preset.file)}`;
		files.set(presetPath, { file: preset.file, contentType: preset.contentType });
		presets.push({ id: preset.id, path: fromSiteRoot(presetPath) });
	}

	return {
		files,
		manifest: { runtime: fromSiteRoot(`/runtime/${runtimeVersion}`), model: fromSiteRoot(modelPath), presets },
	};
};

let catalogue: Promise<Catalogue> | undefined;

/** The background effects' files in this installation; built once, and again after a failure. */
export const getBackgroundEffectsCatalogue = () => {
	catalogue ??= buildCatalogue().catch((err) => {
		catalogue = undefined;
		reportMissingBackgroundEffectsFile('@mediapipe/tasks-vision or @rocket.chat/background-effects-assets', err);
		throw err;
	});
	return catalogue;
};
