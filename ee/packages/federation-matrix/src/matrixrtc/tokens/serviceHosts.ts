import { Logger } from '@rocket.chat/logger';

import { fieldsOf } from './body.js';
import { requestJson } from './outbound.js';

const logger = new Logger('MatrixRTCTokenServiceHosts');

const WELL_KNOWN_MAX_BYTES = 64 * 1024;
const WELL_KNOWN_TIMEOUT_MS = 10_000;
const WELL_KNOWN_MAX_REDIRECTS = 3;
const KNOWN_FOR_MS = 60 * 60 * 1000;
const UNKNOWN_FOR_MS = 5 * 60 * 1000;

/** The host part of a server name or a URL's authority, without its port and brackets, lowercased. */
export const hostOf = (authority: string): string => {
	const trimmed = authority.trim().toLowerCase();
	if (trimmed.startsWith('[')) {
		return trimmed.slice(1, trimmed.indexOf(']'));
	}
	const colons = trimmed.split(':').length - 1;
	// A bare IPv6 literal has several colons and no port.
	return colons === 1 ? trimmed.slice(0, trimmed.indexOf(':')) : trimmed;
};

const hostOfUrl = (url: unknown): string | undefined => {
	if (typeof url !== 'string') {
		return undefined;
	}
	try {
		return hostOf(new URL(url).host);
	} catch {
		return undefined;
	}
};

/**
 * A homeserver's `.well-known` document. Matrix discovery follows redirects, so this does too, a few hops at most:
 * the request carries nothing of this server's, and every hop is held to the same HTTPS and public-address rules.
 */
const wellKnown = async (serverName: string, path: string): Promise<Record<string, unknown> | undefined> => {
	try {
		let url = `https://${serverName}/.well-known/matrix/${path}`;
		for (let hop = 0; hop <= WELL_KNOWN_MAX_REDIRECTS; hop++) {
			const { status, body, location } = await requestJson(url, {
				method: 'GET',
				maxBytes: WELL_KNOWN_MAX_BYTES,
				timeoutMs: WELL_KNOWN_TIMEOUT_MS,
			});
			if (!location) {
				return status >= 200 && status < 300 ? fieldsOf(body) : undefined;
			}
			url = location;
		}
		return undefined;
	} catch (err) {
		logger.debug({ msg: 'Could not read a homeserver .well-known', serverName, path, err });
		return undefined;
	}
};

/**
 * The hosts a homeserver serves from: its server name, where it delegates federation to, and the token services its
 * clients are told to use. These are the only hosts that can speak for its members' calls.
 */
const discoverHosts = async (serverName: string): Promise<Set<string>> => {
	const hosts = new Set([hostOf(serverName)]);

	const [server, client] = await Promise.all([wellKnown(serverName, 'server'), wellKnown(serverName, 'client')]);

	const delegated = server?.['m.server'];
	if (typeof delegated === 'string' && delegated) {
		hosts.add(hostOf(delegated));
	}

	const foci = client?.['org.matrix.msc4143.rtc_foci'];
	if (Array.isArray(foci)) {
		for (const focus of foci) {
			const host = hostOfUrl(fieldsOf(focus)?.livekit_service_url);
			if (host) {
				hosts.add(host);
			}
		}
	}

	return hosts;
};

const known = new Map<string, { hosts: Promise<Set<string>>; until: number }>();

export const hostsOfHomeserver = (serverName: string, now = Date.now()): Promise<Set<string>> => {
	const key = serverName.toLowerCase();
	const cached = known.get(key);
	if (cached && cached.until > now) {
		return cached.hosts;
	}

	const hosts = discoverHosts(key);
	const entry = { hosts, until: now + UNKNOWN_FOR_MS };
	known.set(key, entry);
	// What the homeserver says about itself is kept for an hour; a homeserver that did not answer is asked again sooner.
	void hosts.then((found) => {
		if (found.size > 1) {
			entry.until = Date.now() + KNOWN_FOR_MS;
		}
	});
	return hosts;
};

export const forgetHomeserverHosts = (): void => known.clear();

/** Whether a token service can speak for a homeserver's members: it must be on one of that homeserver's hosts. */
export const isTokenServiceOf = async (serverName: string, serviceUrl: string): Promise<boolean> => {
	const host = hostOfUrl(serviceUrl);
	return !!host && (await hostsOfHomeserver(serverName)).has(host);
};
