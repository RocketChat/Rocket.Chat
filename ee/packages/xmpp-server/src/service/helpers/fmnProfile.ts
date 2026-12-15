import type { XMPPServerConfiguration } from '../configuration';

/** A setting the FMN Spiral 6 profile needs and does not find (fmn-spiral-6 profile R3) */
export type FmnProfileDeviation = {
	id:
		| 'tls'
		| 'trust-anchors'
		| 'revocation'
		| 'open-federation'
		| 'user-search'
		| 'labels-off'
		| 'labels-optional'
		| 'peer-clearance';
	detail: string;
};

/** What the health check reads: the server's configuration, the labels' state and the domains holding a clearance */
export type FmnProfileInput = {
	config: Pick<XMPPServerConfiguration, 'tlsCert' | 'tlsKey' | 'tlsCa' | 'tlsCrl' | 'tlsOcsp' | 'domainAllowList' | 'userSearch'>;
	labelsOn: boolean;
	labelsRequired: boolean;
	clearedDomains: ReadonlySet<string>;
};

const isBlank = (value: string): boolean => value.trim() === '';

/** Every setting that keeps the workspace from the FMN Spiral 6 profile, in a stable order (R3) */
export function fmnProfileDeviations({ config, labelsOn, labelsRequired, clearedDomains }: FmnProfileInput): FmnProfileDeviation[] {
	const deviations: FmnProfileDeviation[] = [];
	if (isBlank(config.tlsCert) || isBlank(config.tlsKey)) {
		deviations.push({ id: 'tls', detail: 'No TLS certificate or key: the server does not start under the profile' });
	}
	if (isBlank(config.tlsCa)) {
		deviations.push({
			id: 'trust-anchors',
			detail: "No trusted certificate authorities: peers are checked against the system's public ones",
		});
	}
	if (isBlank(config.tlsCrl) && !config.tlsOcsp) {
		deviations.push({ id: 'revocation', detail: 'No certificate revocation list and OCSP is off: revoked peer certificates are accepted' });
	}
	if (!config.domainAllowList.length) {
		deviations.push({ id: 'open-federation', detail: 'No domain allow list: any domain may federate' });
	}
	if (!config.userSearch) {
		deviations.push({ id: 'user-search', detail: "User search is off: other servers cannot search this server's users (PRF-176)" });
	}
	if (!labelsOn) {
		deviations.push({ id: 'labels-off', detail: 'Security labels are off: ABAC, the label setting and an active policy are all needed' });
		return deviations;
	}
	if (!labelsRequired) {
		deviations.push({ id: 'labels-optional', detail: 'Messages may be sent without a security label' });
	}
	const uncleared = config.domainAllowList.filter((domain) => !clearedDomains.has(domain));
	if (uncleared.length) {
		deviations.push({
			id: 'peer-clearance',
			detail: `Allowed domains without a clearance receive nothing labelled: ${uncleared.join(', ')}`,
		});
	}
	return deviations;
}
