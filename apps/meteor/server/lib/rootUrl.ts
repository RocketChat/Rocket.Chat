type RuntimeConfig = { ROOT_URL?: string; ROOT_URL_PATH_PREFIX?: string };

const fromEnv = (rootUrl = process.env.ROOT_URL): RuntimeConfig => ({
	ROOT_URL: rootUrl,
	ROOT_URL_PATH_PREFIX: rootUrl ? new URL(rootUrl).pathname.replace(/\/+$/, '') : '',
});

// kept on the global the web client page reads it from
const runtimeConfig = (): RuntimeConfig => {
	const runtime = globalThis as { __meteor_runtime_config__?: RuntimeConfig };
	runtime.__meteor_runtime_config__ ??= fromEnv();
	return runtime.__meteor_runtime_config__;
};

/** The server's `ROOT_URL`, which follows the `Site_Url` setting. */
export const getRootUrl = (): string | undefined => runtimeConfig().ROOT_URL;

/** The path `ROOT_URL` puts every route under, `''` when it has none. */
export const getRootUrlPathPrefix = (): string => runtimeConfig().ROOT_URL_PATH_PREFIX || '';

export const setRootUrl = (value: string): void => {
	runtimeConfig().ROOT_URL = value;
};
