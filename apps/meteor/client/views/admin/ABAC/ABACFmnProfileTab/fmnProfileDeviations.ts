/** Where an administrator goes to correct a deviation */
export type FmnProfileTarget = 'xmpp-settings' | 'security-labels' | 'peer-clearances';

type DeviationGuide = { title: string; fix: string; target: FmnProfileTarget };

/** What each deviation of the FMN Spiral 6 profile is called, what to change, and where (fmn-spiral-6 profile R3) */
export const FMN_PROFILE_DEVIATIONS = {
	'tls': { title: 'XMPP_FMN_Profile_Deviation_TLS', fix: 'XMPP_FMN_Profile_Deviation_TLS_Fix', target: 'xmpp-settings' },
	'trust-anchors': {
		title: 'XMPP_FMN_Profile_Deviation_Trust_Anchors',
		fix: 'XMPP_FMN_Profile_Deviation_Trust_Anchors_Fix',
		target: 'xmpp-settings',
	},
	'revocation': {
		title: 'XMPP_FMN_Profile_Deviation_Revocation',
		fix: 'XMPP_FMN_Profile_Deviation_Revocation_Fix',
		target: 'xmpp-settings',
	},
	'open-federation': {
		title: 'XMPP_FMN_Profile_Deviation_Open_Federation',
		fix: 'XMPP_FMN_Profile_Deviation_Open_Federation_Fix',
		target: 'xmpp-settings',
	},
	'user-search': {
		title: 'XMPP_FMN_Profile_Deviation_User_Search',
		fix: 'XMPP_FMN_Profile_Deviation_User_Search_Fix',
		target: 'xmpp-settings',
	},
	'labels-off': {
		title: 'XMPP_FMN_Profile_Deviation_Labels_Off',
		fix: 'XMPP_FMN_Profile_Deviation_Labels_Off_Fix',
		target: 'security-labels',
	},
	'labels-optional': {
		title: 'XMPP_FMN_Profile_Deviation_Labels_Optional',
		fix: 'XMPP_FMN_Profile_Deviation_Labels_Optional_Fix',
		target: 'security-labels',
	},
	'peer-clearance': {
		title: 'XMPP_FMN_Profile_Deviation_Peer_Clearance',
		fix: 'XMPP_FMN_Profile_Deviation_Peer_Clearance_Fix',
		target: 'peer-clearances',
	},
} as const satisfies Record<string, DeviationGuide>;

export const FMN_PROFILE_TARGET_LABELS = {
	'xmpp-settings': 'XMPP_FMN_Profile_Open_XMPP_Settings',
	'security-labels': 'XMPP_FMN_Profile_Open_Security_Labels',
	'peer-clearances': 'XMPP_FMN_Profile_Open_Peer_Clearances',
} as const satisfies Record<FmnProfileTarget, string>;

export const fmnProfileDeviationGuide = (id: string): DeviationGuide | undefined =>
	Object.hasOwn(FMN_PROFILE_DEVIATIONS, id) ? FMN_PROFILE_DEVIATIONS[id as keyof typeof FMN_PROFILE_DEVIATIONS] : undefined;
