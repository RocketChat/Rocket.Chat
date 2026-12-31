type RuntimeConfig = { ROOT_URL?: string; ROOT_URL_PATH_PREFIX?: string };

const parseRootUrl = (rootUrl: string): URL => {
	const url = URL.canParse(rootUrl) ? new URL(rootUrl) : undefined;
	// `localhost:3000` parses as a URL whose protocol is `localhost:`
	if (!url?.host || !['http:', 'https:'].includes(url.protocol)) {
		throw new Error('$ROOT_URL, if specified, must be an URL');
	}
	return url;
};

const fromEnv = (rootUrl = process.env.ROOT_URL): RuntimeConfig => ({
	ROOT_URL: rootUrl,
	ROOT_URL_PATH_PREFIX: rootUrl ? parseRootUrl(rootUrl).pathname.replace(/\/+$/, '') : '',
});

let config: RuntimeConfig | undefined;
const runtimeConfig = (): RuntimeConfig => {
	config ??= fromEnv();
	return config;
};

/** The server's `ROOT_URL`, which follows the `Site_Url` setting. */
export const getRootUrl = (): string | undefined => runtimeConfig().ROOT_URL;

/** The path `ROOT_URL` puts every route under, `''` when it has none. */
export const getRootUrlPathPrefix = (): string => runtimeConfig().ROOT_URL_PATH_PREFIX || '';

export const setRootUrl = (value: string): void => {
	runtimeConfig().ROOT_URL = value;
};
