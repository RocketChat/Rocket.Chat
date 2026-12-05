/**
 * The kind of a SPIF `securityCategoryTag`: enumerated tags keep their `enumType`, and `tagType7` tags are informative.
 * STANAG 4774 collapses these to its `Category@Type` values PERMISSIVE, RESTRICTIVE and INFORMATIVE.
 */
export type SecurityCategoryTagType = 'restrictive' | 'permissive' | 'enumeratedRestrictive' | 'enumeratedPermissive' | 'informative';

/**
 * One category value, identified the way an ESS security label identifies it.
 */
export type SecurityCategory = {
	/** OID of the SPIF `securityCategoryTagSet` */
	tagSetId: string;
	tagType: SecurityCategoryTagType;
	/** The `lacv` of the SPIF `tagCategory`, as written in the SPIF */
	lacv: string;
};

/**
 * A confidentiality label bound to a piece of data (STANAG 4774 `ConfidentialityInformation`).
 * Names and markings are not stored: they are derived from the policy, so a SPIF update re-renders every label.
 */
export type ISecurityLabel = {
	/** OID of the SPIF `securityPolicyId` */
	policyId: string;
	/** The `lacv` of the SPIF `securityClassification` */
	classification: number;
	categories: SecurityCategory[];
	creationDateTime?: Date;
	reviewDateTime?: Date;
};

/**
 * Whether the messages of a room carry security labels, and the label preselected for its senders.
 */
export type IRoomSecurityLabels = {
	enabled: boolean;
	/** A label not yet applied to anything, hence without dates */
	defaultLabel?: Pick<ISecurityLabel, 'policyId' | 'classification' | 'categories'>;
};

/**
 * Where a message's label came from.
 */
export type SecurityLabelSource = 'sender' | 'room-default' | 'workspace-default' | 'quote' | 'peer';

/**
 * How a label came to be on a message, kept so an audit can tell which policy version it was checked against.
 */
export type ISecurityLabelMeta = {
	policyVersion?: string;
	source: SecurityLabelSource;
	appliedBy: { _id: string; username?: string };
	appliedAt: Date;
};

/**
 * The fields the server sets on a labelled message.
 */
export type SecurityLabelledFields = {
	securityLabel: ISecurityLabel;
	securityLabelMeta: ISecurityLabelMeta;
	securityAccess: ISecurityAccessRequirement;
};

/**
 * What a user may read, or what a room may carry, under one policy.
 */
export type ISecurityClearance = {
	policyId: string;
	/** `lacv`s of the classifications covered */
	classifications: number[];
	categories: SecurityCategory[];
};

/**
 * The user-facing rendition of a label (XEP-0258 `displaymarking`).
 */
export type SecurityLabelDisplayMarking = {
	text: string;
	fgcolor: string;
	bgcolor: string;
};

/**
 * One label a sender may pick (XEP-0258 catalog `item`).
 */
export type SecurityLabelCatalogItem = {
	/** Human-readable path that identifies the item in the catalog */
	selector: string;
	default: boolean;
	label: ISecurityLabel;
	marking: SecurityLabelDisplayMarking;
};

/**
 * What a reader must hold to read a labeled message, flattened so a database query can check it: the classification,
 * every key in `required`, and at least one key of each `anyOf` group. Keys identify categories as
 * `tagSetId|tagType|lacv`.
 */
export type ISecurityAccessRequirement = {
	policyId: string;
	classification: number;
	required: string[];
	anyOf: { keys: string[] }[];
};

/**
 * A reader's clearances flattened the same way, one entry per policy.
 */
export type ISecurityReaderAccess = {
	policyId: string;
	classifications: number[];
	keys: string[];
}[];

/**
 * Whom a message query reads for: a person, as their access flattens, or the server itself, which reads every
 * message. A workspace that never had a security policy has no labelled messages, so its readers are unrestricted.
 */
export type MessageReader = ISecurityReaderAccess | 'system' | 'unrestricted';

/**
 * A classification offered to someone composing a label, with its marking as shown on its own.
 */
export type SecurityLabelClassificationOption = {
	lacv: number;
	name: string;
	marking: string;
	color: string;
};

/**
 * One SPIF `securityCategoryTag` offered to someone composing a label: the categories they may pick from it.
 */
export type SecurityLabelTagOption = {
	tagSetId: string;
	tagType: SecurityCategoryTagType;
	name: string;
	singleSelection: boolean;
	categories: (SecurityCategory & { name: string })[];
};

/**
 * The pieces a label may be composed of in one place: any combination of them is within every clearance that
 * applies there, while the SPIF's own rules on combinations are checked when the label is used.
 */
export type SecurityLabelOptions = {
	policyId: string;
	policyName: string;
	classifications: SecurityLabelClassificationOption[];
	tags: SecurityLabelTagOption[];
};

/**
 * How a label reads under the active policy: whether the policy accepts it, as a whole and as the short form
 * shown next to a message.
 */
export type SecurityLabelDescription = {
	valid: boolean;
	marking: SecurityLabelDisplayMarking;
	portionMarking: SecurityLabelDisplayMarking;
	details: SecurityLabelDetails;
};

/**
 * What a label is made of, as the active policy names it, for someone reading the label in full.
 */
export type SecurityLabelDetails = {
	policyName: string;
	policyVersion?: string;
	/** Absent when the policy does not define the label's classification */
	classification?: { name: string; color: string; marking: string };
	/** The tags the label uses, each with the names of its categories */
	tags: { name: string; tagType: SecurityCategoryTagType; categories: string[] }[];
};

/**
 * Why a message from a remote XMPP server was refused, as the audit log records it.
 */
export type XmppMessageRefusalReason = 'peer-not-cleared' | 'room-not-cleared' | 'no-label' | 'invalid-label' | 'label-changed';

/**
 * Whether a message from a remote XMPP server may enter a room, and under which label. A refusal names the stanza error
 * condition the sender is answered with.
 */
export type XmppMessageDecision =
	| { accept: true; label?: ISecurityLabel }
	| { accept: false; condition: 'policy-violation' | 'not-acceptable'; reason: XmppMessageRefusalReason };
