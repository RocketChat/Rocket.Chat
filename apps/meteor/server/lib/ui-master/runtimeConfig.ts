import { getRootUrl, getRootUrlPathPrefix } from '../rootUrl';
import { getClientVersion } from './clientVersion';

const { _id: arch, versionRefreshable, versionNonRefreshable } = getClientVersion();

/** The values the web client reads from the page: where the server is and which build the page loads. */
export const getRuntimeConfig = () => ({
	ROOT_URL: getRootUrl(),
	ROOT_URL_PATH_PREFIX: getRootUrlPathPrefix(),
	isModern: true,
	autoupdate: { versions: { [arch]: { versionRefreshable, versionNonRefreshable } } },
});

/**
 * The page's runtime config as a JSON data block: the browser never runs it, so a Content-Security-Policy without
 * inline scripts still lets the client read it.
 */
export const runtimeConfigTag = (): string =>
	// Escaping `<` keeps a value such as `</script>` from closing the block.
	`<script type="application/json" id="rc-runtime-config">${JSON.stringify(getRuntimeConfig()).replace(/</g, '\\u003c')}</script>`;
