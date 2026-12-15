// Single point of access to the page's runtime config (ROOT_URL, ROOT_URL_PATH_PREFIX and the client's build). The
// server renders it as a JSON data block; a page built elsewhere (the desktop app's UI preview, ui-preview) defines
// `__meteor_runtime_config__` instead.

type ClientBuildVersions = { versionRefreshable?: string; versionNonRefreshable?: string };

type RuntimeConfig = {
	ROOT_URL?: string;
	ROOT_URL_PATH_PREFIX?: string;
	isModern?: boolean;
	autoupdate?: { versions?: Record<string, ClientBuildVersions> };
};

let pageConfig: RuntimeConfig | undefined;

const readPageConfig = (): RuntimeConfig | undefined => {
	const text = document.getElementById('rc-runtime-config')?.textContent;
	return text ? (JSON.parse(text) as RuntimeConfig) : undefined;
};

const getConfig = (): RuntimeConfig | undefined => {
	pageConfig ??= readPageConfig();
	if (pageConfig) {
		return pageConfig;
	}
	if (typeof __meteor_runtime_config__ !== 'object' || __meteor_runtime_config__ === null) {
		return undefined;
	}
	return __meteor_runtime_config__;
};

export const getRootUrl = (): string | undefined => getConfig()?.ROOT_URL;

export const getRootUrlPathPrefix = (): string => getConfig()?.ROOT_URL_PATH_PREFIX ?? '';

/** The build this page runs: its client architecture and the versions the server computed for it. */
export const getClientBuild = (): ({ arch: string } & ClientBuildVersions) | undefined => {
	const config = getConfig();
	const arch = config?.isModern === false ? 'web.browser.legacy' : 'web.browser';
	const versions = config?.autoupdate?.versions?.[arch];
	return versions && { arch, ...versions };
};

export const setRootUrl = (value: string): void => {
	const config = getConfig();
	if (config) {
		config.ROOT_URL = value;
	}
};
