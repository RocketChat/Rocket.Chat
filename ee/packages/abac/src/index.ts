import { randomUUID } from 'node:crypto';
import { domainToASCII } from 'node:url';

import { api, Authorization, License, Message, Room, ServiceClass, Settings } from '@rocket.chat/core-services';
import type {
	AbacActor,
	AbacCreationAttributesResult,
	AbacMembershipPreviewResult,
	AbacRoomAttributesGrant,
	AbacRoomMembershipPreviewPage,
	AbacUsersAllowedInRoomResult,
	IAbacService,
	SecurityLabelAccess,
} from '@rocket.chat/core-services';
import {
	AbacAccessOperation,
	AbacObjectType,
	isAbacPdpType,
	isAbacAttributeStoreType,
	roomTakesSecurityLabels,
} from '@rocket.chat/core-typings';
import type {
	IAbacAttribute,
	IAbacAttributeDefinition,
	IAbacAssignableAttribute,
	IAbacRoomMembershipPreview,
	IMessage,
	IRoom,
	IRoomAbacRedaction,
	AtLeast,
	IUser,
	ILDAPEntry,
	AbacAuditReason,
	AbacAttributeStoreType,
	AbacPdpType,
	AbacUserIdentifiers,
	MinimalApp,
	ISecurityLabel,
	IRoomSecurityLabels,
	AbacRoomSecurityLabelsChange,
	MessageTypesValues,
	ISecurityReaderAccess,
	IAbacSecurityPolicy,
	AbacSecurityPolicyCheck,
	AbacSecurityPolicySummary,
	SecurityLabelDescription,
	SecurityLabelOptions,
	SecurityLabelledFields,
	IXmppPeerClearance,
	XmppMessageDecision,
	XmppMessageRefusalReason,
} from '@rocket.chat/core-typings';
import { Rooms, AbacAttributes, AbacSecurityPolicies, Messages, Users, Subscriptions, XmppPeerClearances } from '@rocket.chat/models';
import {
	accessRequirement,
	attributesFromPolicy,
	buildCatalog,
	checkSpif,
	CLASSIFICATION_ATTRIBUTE_KEY,
	combineLabels,
	decodeMessageSecurityLabel,
	decodeSecurityLabel,
	defaultCatalogEntries,
	describePolicy,
	dominates,
	encodeSecurityLabel,
	parseSpif,
	sameLabel,
} from '@rocket.chat/security-labels';
import type { SecurityPolicy, SpifAttribute } from '@rocket.chat/security-labels';
import { escapeRegExp, isTruthy } from '@rocket.chat/tools';
import type { Document, UpdateFilter } from 'mongodb';
import pLimit from 'p-limit';

import { Audit } from './audit';
import { VirtruClient } from './clients/virtru/VirtruClient';
import {
	AbacError,
	AbacErrorCode,
	AbacAttributeInUseError,
	AbacAttributeNotFoundError,
	AbacDuplicateAttributeKeyError,
	AbacInvalidAttributeValuesError,
	AbacUnsupportedObjectTypeError,
	AbacUnsupportedOperationError,
	PdpUnavailableError,
	PdpHealthCheckError,
	AbacContractError,
	AbacRoomNotFoundError,
} from './errors';
import {
	getAbacRoom,
	assertRoomAcceptsAttributes,
	diffAttributes,
	extractAttribute,
	diffAttributeSets,
	validateAndNormalizeAttributes,
	findOrderedWithSeveralValues,
	ensureAttributeDefinitionsExist,
	sortByKey,
	toCreationDenial,
	toAttributeDefinitions,
	listAttributeDefinitions,
	verdictOf,
	previewRetainingEveryone,
	withRoomRoles,
	PREVIEW_READ_OPTIONS,
	PREVIEW_SCAN_LIMIT,
	type PreviewSubject,
	MAX_ABAC_ATTRIBUTE_KEYS,
	stripTrailingSlashes,
	requirementsTightened,
	type AttributeRules,
} from './helper';
import { logger } from './logger';
import { isWorkspaceDefaultLabel, readSentLabel, workspaceDefaultLabel } from './messageLabel';
import type { WorkspaceDefaultLabel } from './messageLabel';
import type { Evaluation, IPolicyDecisionPoint, VirtruPDPConfig } from './pdp';
import { LocalPDP, VirtruPDP } from './pdp';
import type { EvaluableSubject, LabelCheck, LabelRefusal } from './pdp/types';
import { LocalAttributeStore, VirtruAttributeStore } from './store';
import type { AttributeStoreDescriptor, AttributeStoreSelectionContext, IAttributeStore } from './store';
import { SpifAttributeStore } from './store/SpifAttributeStore';

// Limit concurrent user removals to avoid overloading the server with too many operations at once
const limit = pLimit(20);

const MASS_REMOVAL_SUMMARY_THRESHOLD = 50;

type LabelledRoom = Pick<IRoom, '_id' | 'abacAttributes' | 'securityLabels'>;

type PeerRoom = LabelledRoom & Pick<IRoom, 't' | 'name' | 'xmppFederation'>;

const PEER_ROOM_PROJECTION = { _id: 1, t: 1, name: 1, abacAttributes: 1, securityLabels: 1, xmppFederation: 1 } as const;

type PeerLabel = { label: ISecurityLabel; source: 'peer' | 'room-default' | 'workspace-default' };

type PeerLabelDecision = { accept: true; chosen?: PeerLabel } | Extract<XmppMessageDecision, { accept: false }>;

const refusePeer = (reason: XmppMessageRefusalReason): Extract<XmppMessageDecision, { accept: false }> => ({
	accept: false,
	condition: reason === 'invalid-label' || reason === 'label-changed' ? 'not-acceptable' : 'policy-violation',
	reason,
});

const peerRefusalCodes: Record<XmppMessageRefusalReason, AbacErrorCode> = {
	'peer-not-cleared': AbacErrorCode.SecurityLabelPeerNotCleared,
	'room-not-cleared': AbacErrorCode.SecurityLabelNotAllowedInRoom,
	'no-label': AbacErrorCode.SecurityLabelRequired,
	'invalid-label': AbacErrorCode.SecurityLabelInvalid,
	'label-changed': AbacErrorCode.SecurityLabelEditNotAllowed,
};

/** The remote server a local member's message in `room` goes to as a whole: the other end of a direct message, or the server hosting the room. */
const xmppDestinationOf = (room: PeerRoom): string | undefined =>
	room.xmppFederation?.role === 'dm' || room.xmppFederation?.role === 'remote-muc' ? room.xmppFederation.origin : undefined;

type CreationDenial = Extract<AbacCreationAttributesResult, { allowed: false }>;

const policyRef = ({ id, name, version }: AbacSecurityPolicySummary) => ({ policyId: id, name, version });

/** A remote XMPP domain in the one spelling the XMPP server compares, or a refusal for anything that is not a domain. */
const xmppPeerDomain = (domain: string): string => {
	const trimmed = domain.trim();
	const ascii = /[\s/?#\\%@:]/.test(trimmed) ? '' : domainToASCII(trimmed).replace(/\.$/, '');
	if (!ascii || ascii.split('.').includes('')) {
		throw new AbacContractError(AbacErrorCode.XmppPeerDomainInvalid);
	}
	return ascii.toLowerCase();
};

const generatedAttribute = ({ key, values, rule, source }: SpifAttribute): Pick<IAbacAttribute, 'key' | 'values' | 'rule' | 'source'> => ({
	key,
	values,
	rule,
	source:
		source.kind === 'tag'
			? { kind: 'spif', policyId: source.policyId, tagSetId: source.tagSetId, tagType: source.tagType }
			: { kind: 'spif', policyId: source.policyId },
});

const valuesRemoved = (before: SpifAttribute[], after: SpifAttribute[]): IAbacAttributeDefinition[] => {
	const kept = new Map(after.map(({ key, values }) => [key, new Set(values)]));
	return before.flatMap(({ key, values }) => {
		const removed = values.filter((value) => !kept.get(key)?.has(value));
		return removed.length ? [{ key, values: removed }] : [];
	});
};

const refusalCodes: Record<LabelRefusal, AbacErrorCode> = {
	'no-answer': AbacErrorCode.SecurityLabelsUnavailable,
	'invalid-label': AbacErrorCode.SecurityLabelInvalid,
	'not-cleared': AbacErrorCode.SecurityLabelNotCleared,
	'not-allowed-in-room': AbacErrorCode.SecurityLabelNotAllowedInRoom,
	'peer-not-cleared': AbacErrorCode.SecurityLabelPeerNotCleared,
};

const roomSecurityLabelsMessages = {
	'enabled': 'abac-security-labels-enabled',
	'disabled': 'abac-security-labels-disabled',
	'default-changed': 'abac-security-labels-default-changed',
} as const satisfies Record<AbacRoomSecurityLabelsChange, MessageTypesValues>;

/**
 * What a new room label setting changes, if anything: being turned on or off outweighs a new default.
 */
function roomSecurityLabelsChange(
	previous: IRoomSecurityLabels | undefined,
	next: IRoomSecurityLabels,
): AbacRoomSecurityLabelsChange | undefined {
	if (Boolean(previous?.enabled) !== next.enabled) {
		return next.enabled ? 'enabled' : 'disabled';
	}
	if (!next.enabled) {
		return undefined;
	}
	const [before, after] = [previous?.defaultLabel, next.defaultLabel];
	if (!before && !after) {
		return undefined;
	}
	return before && after && sameLabel(before, after) ? undefined : 'default-changed';
}

function assertLabelCheck(check: LabelCheck): void {
	if (!check.allowed) {
		throw new AbacContractError(refusalCodes[check.reason], check.violations && { violations: check.violations });
	}
}

export class AbacService extends ServiceClass implements IAbacService {
	protected name = 'abac';

	private pdp: IPolicyDecisionPoint | null = null;

	private virtruPdpConfig: VirtruPDPConfig = {
		baseUrl: '',
		clientId: '',
		clientSecret: '',
		oidcEndpoint: '',
		defaultEntityKey: 'emailAddress',
		attributeNamespace: 'example.com',
	};

	private virtruClient = new VirtruClient(this.virtruPdpConfig);

	private abacEnabled?: boolean;

	private pdpTypeSetting?: AbacPdpType;

	private attributeStoreSetting?: AbacAttributeStoreType;

	private enforceAllRooms = false;

	private requiredAttributeKeys = new Set<string>();

	private attributeRules: AttributeRules = new Map();

	private securityPolicy?: SecurityPolicy;

	private messageLabelSettings: { enabled: boolean; required: boolean; workspaceDefault: WorkspaceDefaultLabel; allowTextEdits: boolean } =
		{
			enabled: false,
			required: true,
			workspaceDefault: 'none',
			allowTextEdits: true,
		};

	private readonly attributeStores: Record<AbacAttributeStoreType, AttributeStoreDescriptor> = {
		local: { store: new LocalAttributeStore(), isEligible: () => true },
		spif: {
			store: new SpifAttributeStore(),
			isEligible: (ctx) => ctx.abacEnabled && ctx.pdpType === 'local' && ctx.licensed && this.securityPolicy !== undefined,
		},
		virtru: {
			store: new VirtruAttributeStore(this.virtruClient),
			isEligible: (ctx) => ctx.abacEnabled && ctx.pdpType === 'virtru' && ctx.licensed,
		},
	};

	private lastSelectedStore?: IAttributeStore;

	decisionCacheTimeout = 60; // seconds

	constructor() {
		super();

		this.onEvent('abac.securityPolicyChanged', async (): Promise<void> => {
			await this.loadSecurityPolicy();
		});

		this.onSettingChanged('ABAC_PDP_Type', async ({ setting }): Promise<void> => {
			const { value } = setting;
			if (!isAbacPdpType(value)) {
				return;
			}

			if (value === 'virtru') {
				await this.loadVirtruPdpConfig();
			}

			const restrictToOwnedAttributes = await Settings.get<boolean>('ABAC_Restrict_To_Owned_Attributes');
			const prevEffective = await this.computeEffectiveStoreType();
			this.pdpTypeSetting = value;
			this.setPdpStrategy(value, restrictToOwnedAttributes);
			await this.fireEffectiveStoreTransitionIfChanged(prevEffective);
			if (value === 'local' && this.attributeStoreSetting === 'virtru') {
				try {
					await Settings.set('ABAC_Attribute_Store', 'local');
				} catch (err) {
					logger.error({ msg: 'Failed to cascade ABAC_Attribute_Store=local on PDP change to local', err });
				}
			}
		});

		this.onSettingChanged('ABAC_Security_Labels_Enabled', async ({ setting }): Promise<void> => {
			this.messageLabelSettings.enabled = setting.value === true;
		});

		this.onSettingChanged('ABAC_Security_Labels_Required', async ({ setting }): Promise<void> => {
			this.messageLabelSettings.required = setting.value !== false;
		});

		this.onSettingChanged('ABAC_Security_Labels_Default_Room_Label', async ({ setting }): Promise<void> => {
			this.messageLabelSettings.workspaceDefault = isWorkspaceDefaultLabel(setting.value) ? setting.value : 'none';
		});

		this.onSettingChanged('ABAC_Security_Labels_Allow_Text_Edits', async ({ setting }): Promise<void> => {
			this.messageLabelSettings.allowTextEdits = setting.value !== false;
		});

		this.onSettingChanged('ABAC_Enabled', async ({ setting }): Promise<void> => {
			this.abacEnabled = setting.value as boolean;
		});

		this.onSettingChanged('ABAC_Attribute_Store', async ({ setting }): Promise<void> => {
			const { value } = setting;
			if (!isAbacAttributeStoreType(value)) {
				return;
			}

			const prevSetting = this.attributeStoreSetting;
			const prevEffective = await this.computeEffectiveStoreType();
			this.attributeStoreSetting = value;
			if (prevSetting !== undefined) {
				await this.fireEffectiveStoreTransitionIfChanged(prevEffective);
			}
		});

		this.onSettingChanged('ABAC_Restrict_To_Owned_Attributes', async ({ setting }): Promise<void> => {
			const { value } = setting;
			if (typeof value === 'boolean' && this.pdp instanceof LocalPDP) {
				this.pdp.setRestrictToOwnedAttributes(value);
			}
		});

		this.onSettingChanged('ABAC_Enforce_All_Rooms', async ({ setting }): Promise<void> => {
			this.enforceAllRooms = setting.value as boolean;
		});

		this.onSettingChanged('ABAC_Required_Attributes', async ({ setting }): Promise<void> => {
			this.requiredAttributeKeys = new Set(setting.value as string[]);
		});

		this.onSettingChanged('Abac_Cache_Decision_Time_Seconds', async ({ setting }): Promise<void> => {
			const { value } = setting;
			if (typeof value !== 'number') {
				return;
			}
			this.decisionCacheTimeout = value;
		});

		this.onSettingChanged('ABAC_Virtru_Base_URL', async ({ setting }): Promise<void> => {
			this.virtruPdpConfig.baseUrl = stripTrailingSlashes(setting.value as string);
			this.syncVirtruPdpConfig();
		});

		this.onSettingChanged('ABAC_Virtru_Client_ID', async ({ setting }): Promise<void> => {
			this.virtruPdpConfig.clientId = setting.value as string;
			this.syncVirtruPdpConfig();
		});

		this.onSettingChanged('ABAC_Virtru_Client_Secret', async ({ setting }): Promise<void> => {
			this.virtruPdpConfig.clientSecret = setting.value as string;
			this.syncVirtruPdpConfig();
		});

		this.onSettingChanged('ABAC_Virtru_OIDC_Endpoint', async ({ setting }): Promise<void> => {
			this.virtruPdpConfig.oidcEndpoint = stripTrailingSlashes(setting.value as string);
			this.syncVirtruPdpConfig();
		});

		this.onSettingChanged('ABAC_Virtru_Default_Entity_Key', async ({ setting }): Promise<void> => {
			this.virtruPdpConfig.defaultEntityKey = setting.value as VirtruPDPConfig['defaultEntityKey'];
			this.syncVirtruPdpConfig();
		});

		this.onSettingChanged('ABAC_Virtru_Attribute_Namespace', async ({ setting }): Promise<void> => {
			this.virtruPdpConfig.attributeNamespace = setting.value as string;
			this.syncVirtruPdpConfig();
		});
	}

	private async loadVirtruPdpConfig(): Promise<void> {
		const [baseUrl, clientId, clientSecret, oidcEndpoint, defaultEntityKey, attributeNamespace] = await Promise.all([
			Settings.get<string>('ABAC_Virtru_Base_URL'),
			Settings.get<string>('ABAC_Virtru_Client_ID'),
			Settings.get<string>('ABAC_Virtru_Client_Secret'),
			Settings.get<string>('ABAC_Virtru_OIDC_Endpoint'),
			Settings.get<string>('ABAC_Virtru_Default_Entity_Key'),
			Settings.get<string>('ABAC_Virtru_Attribute_Namespace'),
		]);

		this.virtruPdpConfig = {
			baseUrl: stripTrailingSlashes(baseUrl || ''),
			clientId: clientId || '',
			clientSecret: clientSecret || '',
			oidcEndpoint: stripTrailingSlashes(oidcEndpoint || ''),
			defaultEntityKey: (defaultEntityKey as VirtruPDPConfig['defaultEntityKey']) || 'emailAddress',
			attributeNamespace: attributeNamespace || 'example.com',
		};
	}

	private syncVirtruPdpConfig(): void {
		this.virtruClient.updateConfig({ ...this.virtruPdpConfig });
		this.lastSelectedStore = undefined;
	}

	private async computeEffectiveStoreType(): Promise<AbacAttributeStoreType> {
		const ctx: AttributeStoreSelectionContext = {
			abacEnabled: this.abacEnabled === true,
			pdpType: this.pdpTypeSetting,
			licensed: await License.hasModule('abac'),
		};
		if (this.attributeStores.spif.isEligible(ctx)) {
			return 'spif';
		}
		const selected = this.attributeStoreSetting ?? 'local';
		return this.attributeStores[selected].isEligible(ctx) ? selected : 'local';
	}

	private async fireEffectiveStoreTransitionIfChanged(prevEffective: AbacAttributeStoreType): Promise<void> {
		const nextEffective = await this.computeEffectiveStoreType();
		if (prevEffective === nextEffective) {
			return;
		}
		void this.onAttributeStoreTransition(prevEffective, nextEffective).catch((err) =>
			logger.error({ msg: 'ABAC attribute-store switch handler failed', err }),
		);
	}

	private async resolveAttributeStore(): Promise<IAttributeStore> {
		const effective = await this.computeEffectiveStoreType();
		const { store } = this.attributeStores[effective];

		if (store !== this.lastSelectedStore) {
			this.lastSelectedStore = store;
			store.onStoreSelected?.();
		}
		return store;
	}

	/**
	 * Whether attribute definitions live in this database, as they do for hand-made ones and for those generated
	 * from a security policy.
	 */
	private definesAttributesLocally(store: IAttributeStore): boolean {
		return store === this.attributeStores.local.store || store === this.attributeStores.spif.store;
	}

	async isExternalAttributeStore(): Promise<boolean> {
		return (await this.resolveAttributeStore()) !== this.attributeStores.local.store;
	}

	private async onAttributeStoreTransition(from: AbacAttributeStoreType, to: AbacAttributeStoreType): Promise<void> {
		if (!(await License.hasModule('abac'))) {
			return;
		}

		try {
			await Settings.set('ABAC_Required_Attributes', []);
		} catch (err) {
			logger.error({ msg: 'Failed to clear ABAC_Required_Attributes on attribute store switch', err });
		}

		const { modifiedCount } = await Rooms.unsetAllAbacAttributes();
		if (modifiedCount > 0) {
			void Audit.attributeStoreSwitched(from, to, modifiedCount);
		}
	}

	setPdpStrategy(strategy: AbacPdpType, restrictToOwnedAttributes = false): void {
		const previousPdp = this.pdp ? this.pdp.constructor.name : 'none';

		switch (strategy) {
			case 'virtru':
				this.virtruClient.updateConfig({ ...this.virtruPdpConfig });
				this.pdp = new VirtruPDP(this.virtruClient);
				this.pdpType = 'virtru';
				break;
			case 'local':
			default:
				this.pdp = new LocalPDP(restrictToOwnedAttributes, this.attributeRules, this.securityPolicy);
				this.pdpType = 'local';
				break;
		}

		logger.debug({
			msg: 'PDP strategy changed',
			from: previousPdp,
			to: this.pdp.constructor.name,
			requestedStrategy: strategy,
		});
	}

	/**
	 * Replaces the rules the local PDP evaluates attributes with, such as those generated from a security policy.
	 */
	setAttributeRules(rules: AttributeRules): void {
		this.attributeRules = rules;
		if (this.pdp instanceof LocalPDP) {
			this.pdp.setAttributeRules(rules);
		}
	}

	/**
	 * Replaces the security policy the local PDP decides labels with, and the attribute rules generated from it;
	 * `undefined` makes labels unavailable.
	 */
	setSecurityPolicy(policy: SecurityPolicy | undefined): void {
		this.securityPolicy = policy;
		if (this.pdp instanceof LocalPDP) {
			this.pdp.setSecurityPolicy(policy);
		}
		this.setAttributeRules(
			new Map(policy ? attributesFromPolicy(policy).map(({ key, rule, values }) => [key, { rule, values }] as const) : []),
		);
	}

	/**
	 * Loads the active security policy from the database, at start-up and when another instance changed it. The
	 * database already reflects the change, so this never clears room attributes. A policy that no longer parses
	 * leaves labels unavailable.
	 */
	async loadSecurityPolicy(): Promise<void> {
		try {
			const active = await AbacSecurityPolicies.findActive({ projection: { xml: 1 } });
			this.setSecurityPolicy(active ? parseSpif(active.xml) : undefined);
		} catch (err) {
			logger.error({ msg: 'Failed to load the active security policy', err });
			this.setSecurityPolicy(undefined);
		}
	}

	async getActiveSecurityPolicy(): Promise<Omit<IAbacSecurityPolicy, 'xml'> | null> {
		return AbacSecurityPolicies.findActive({ projection: { xml: 0 } });
	}

	/**
	 * Checks an uploaded SPIF against the active policy without storing anything.
	 */
	async checkSecurityPolicy(xml: string): Promise<AbacSecurityPolicyCheck> {
		const active = await this.getActiveSecurityPolicy();
		const check = checkSpif(xml, { active: active?.summary, ...(await this.spifLimits()) });
		return check.ok
			? { ok: true, summary: check.summary, description: describePolicy(check.policy), warnings: check.warnings }
			: { ok: false, error: check.error };
	}

	private async spifLimits(): Promise<{ maxBytes?: number }> {
		const kilobytes = await Settings.get<number>('ABAC_Security_Labels_Max_SPIF_Size');
		return kilobytes > 0 ? { maxBytes: kilobytes * 1024 } : {};
	}

	/**
	 * Makes an uploaded SPIF the active policy: its attributes replace every attribute definition, and every
	 * instance reloads it. A newer version of the active policy keeps the room values it still defines and drops
	 * the others; any other change of policy clears room attributes, as switching attribute stores does.
	 */
	async activateSecurityPolicy(
		xml: string,
		actor: AbacActor,
		{ fileName }: { fileName?: string } = {},
	): Promise<{ summary: AbacSecurityPolicySummary; removedValues: IAbacAttributeDefinition[] }> {
		if (this.pdpType !== 'local') {
			throw new AbacContractError(AbacErrorCode.SecurityPolicyRequiresLocalPdp);
		}
		const active = await AbacSecurityPolicies.findActive();
		const check = checkSpif(xml, { active: active?.summary, ...(await this.spifLimits()) });
		if (!check.ok) {
			throw new AbacContractError(AbacErrorCode.SecurityPolicyInvalid, { ...check.error });
		}
		const { policy, summary } = check;
		const attributes = attributesFromPolicy(policy);
		const previous = active && active.policyId === policy.id ? parseSpif(active.xml) : undefined;
		const removedValues = previous ? valuesRemoved(attributesFromPolicy(previous), attributes) : [];

		const prevEffective = await this.computeEffectiveStoreType();

		for (const { key, values } of removedValues) {
			await Rooms.pullAbacAttributeValuesFromAllRooms(key, values);
		}
		if (removedValues.length) {
			await Rooms.removeEmptyAbacAttributesFromAllRooms();
		}
		await AbacAttributes.deleteAllExceptKeys(attributes.map(({ key }) => key));
		for (const attribute of attributes) {
			await AbacAttributes.upsertGeneratedByKey(generatedAttribute(attribute));
		}

		const now = new Date();
		const _id = await AbacSecurityPolicies.insertPolicy({
			policyId: policy.id,
			name: policy.name,
			version: policy.version,
			summary,
			description: describePolicy(policy),
			...(fileName && { fileName }),
			sizeBytes: Buffer.byteLength(xml, 'utf8'),
			xml,
			active: false,
			uploadedAt: now,
			uploadedBy: { _id: actor._id, username: actor.username },
			...(previous && { accessRecompute: {} }),
		});
		await AbacSecurityPolicies.deactivateActive(now);
		await AbacSecurityPolicies.activateById(_id, now);

		this.setSecurityPolicy(policy);
		const nextEffective = await this.computeEffectiveStoreType();
		if (nextEffective !== prevEffective || (active && !previous)) {
			await this.onAttributeStoreTransition(prevEffective, nextEffective);
		}
		await Settings.set('ABAC_Security_Policy_Id', policy.id);
		// Messages may carry labels from now on, so they stay filtered by reader even once the policy is removed.
		await Settings.set('ABAC_Security_Labels_In_Use', true);
		void api.broadcast('abac.securityPolicyChanged');
		void this.recomputeSecurityAccess();
		void Audit.securityPolicyChanged(
			active ? 'replaced' : 'activated',
			policyRef(summary),
			active && policyRef(active.summary),
			removedValues,
			actor,
		);

		return { summary, removedValues };
	}

	/**
	 * Removes the active policy: labels are turned off, the attributes generated from it are deleted, and room
	 * attributes are cleared as switching attribute stores does.
	 */
	async deactivateSecurityPolicy(actor: AbacActor): Promise<void> {
		const active = await AbacSecurityPolicies.findActive({ projection: { xml: 0 } });
		if (!active) {
			throw new AbacContractError(AbacErrorCode.SecurityPolicyNotActive);
		}
		const prevEffective = await this.computeEffectiveStoreType();
		await AbacSecurityPolicies.deactivateActive(new Date());
		await AbacAttributes.deleteAllExceptKeys([]);
		this.setSecurityPolicy(undefined);
		const nextEffective = await this.computeEffectiveStoreType();
		if (nextEffective !== prevEffective) {
			await this.onAttributeStoreTransition(prevEffective, nextEffective);
		}
		await Settings.set('ABAC_Security_Labels_Enabled', false);
		await Settings.set('ABAC_Security_Policy_Id', '');
		void api.broadcast('abac.securityPolicyChanged');
		void Audit.securityPolicyChanged('deactivated', null, policyRef(active.summary), [], actor);
	}

	async decideLabelAccess(userIds: string[], label: ISecurityLabel): Promise<SecurityLabelAccess> {
		if (!this.pdp?.decideLabelAccess) {
			return { permit: [], deny: [], noAnswer: userIds };
		}
		const subjects = await Users.findByIds<EvaluableSubject>(userIds, {
			projection: { _id: 1, username: 1, emails: 1, abacAttributes: 1 },
		}).toArray();
		const decision = this.pdp.decideLabelAccess(subjects, label);
		const found = new Set(subjects.map(({ _id }) => _id));
		return { ...decision, deny: [...decision.deny, ...userIds.filter((id) => !found.has(id))] };
	}

	async getReaderAccess(userId: string): Promise<ISecurityReaderAccess | undefined> {
		if (!this.pdp?.readerAccessOf) {
			return undefined;
		}
		const user = await Users.findOneById<Pick<IUser, 'abacAttributes'>>(userId, { projection: { abacAttributes: 1 } });
		return user ? this.pdp.readerAccessOf(user) : undefined;
	}

	/**
	 * Refuses a label the sender may not use in the room: it must be valid under the active policy, covered by the
	 * sender's clearance and within the room's clearance.
	 */
	async assertLabelAllowed({
		label,
		senderId,
		room,
	}: {
		label: ISecurityLabel;
		senderId: string;
		room: Pick<IRoom, '_id' | 'abacAttributes'>;
	}): Promise<void> {
		const { pdp } = this;
		if (!pdp?.validateSecurityLabel || !pdp.labelAllowedInRoom) {
			throw new AbacContractError(AbacErrorCode.SecurityLabelsUnavailable);
		}
		assertLabelCheck(pdp.validateSecurityLabel(label));

		const { permit, noAnswer } = await this.decideLabelAccess([senderId], label);
		if (noAnswer.length) {
			throw new AbacContractError(AbacErrorCode.SecurityLabelsUnavailable);
		}
		if (!permit.length) {
			throw new AbacContractError(AbacErrorCode.SecurityLabelNotCleared);
		}

		assertLabelCheck(pdp.labelAllowedInRoom(label, room));
	}

	/**
	 * What a label may be composed of in a room: by its sender when one is given, otherwise as the room's default.
	 */
	async getSecurityLabelOptions(rid: string, { senderId, lang }: { senderId?: string; lang?: string }): Promise<SecurityLabelOptions> {
		const room = await Rooms.findOneById<PeerRoom>(rid, { projection: PEER_ROOM_PROJECTION });
		// Private groups and every room federated over XMPP take labels (security-labels R24)
		if (!room || (room.t !== 'p' && room.xmppFederation === undefined)) {
			throw new AbacRoomNotFoundError();
		}
		const sender = senderId
			? ((await Users.findOneById<Pick<IUser, 'abacAttributes'>>(senderId, { projection: { abacAttributes: 1 } })) ?? {})
			: undefined;
		const destination = xmppDestinationOf(room);
		const peer = destination ? ((await XmppPeerClearances.findOneByDomain(destination)) ?? {}) : undefined;
		const options = this.pdp?.securityLabelOptions?.(room, sender, lang, peer);
		if (!options) {
			throw new AbacContractError(AbacErrorCode.SecurityLabelsUnavailable);
		}
		return options;
	}

	async describeSecurityLabel(label: ISecurityLabel, lang?: string): Promise<SecurityLabelDescription> {
		const description = this.pdp?.describeSecurityLabel?.(label, lang);
		if (!description) {
			throw new AbacContractError(AbacErrorCode.SecurityLabelsUnavailable);
		}
		return description;
	}

	/**
	 * What each remote XMPP domain is cleared for; a domain not listed is cleared for nothing.
	 */
	async listXmppPeerClearances(): Promise<IXmppPeerClearance[]> {
		return XmppPeerClearances.findAll();
	}

	/**
	 * Records what a remote XMPP domain is cleared for, as attributes of the active policy, and has every instance reload
	 * the clearances.
	 */
	async setXmppPeerClearance(domain: string, attributes: Record<string, string[]>, actor: AbacActor): Promise<IXmppPeerClearance> {
		const peer = xmppPeerDomain(domain);
		if (!(await AbacSecurityPolicies.findActive({ projection: { _id: 1 } }))) {
			throw new AbacContractError(AbacErrorCode.SecurityPolicyNotActive);
		}
		const normalized = validateAndNormalizeAttributes(attributes);
		await ensureAttributeDefinitionsExist(normalized);

		const previous = await XmppPeerClearances.findOneByDomain(peer);
		const updated = await XmppPeerClearances.setByDomain(peer, normalized, { _id: actor._id, username: actor.username });
		if (!updated) {
			throw new AbacContractError(AbacErrorCode.XmppPeerDomainInvalid);
		}
		await this.clearXmppUsers(peer, normalized);
		void api.broadcast('abac.xmppPeerClearancesChanged');
		void Audit.xmppPeerClearanceChanged(peer, 'set', previous?.abacAttributes ?? null, normalized, actor);
		return updated;
	}

	/**
	 * Clears a remote XMPP domain for nothing again.
	 */
	async removeXmppPeerClearance(domain: string, actor: AbacActor): Promise<void> {
		const peer = xmppPeerDomain(domain);
		const previous = await XmppPeerClearances.findOneByDomain(peer);
		if (!previous) {
			return;
		}
		await XmppPeerClearances.removeByDomain(peer);
		await this.clearXmppUsers(peer, undefined);
		void api.broadcast('abac.xmppPeerClearancesChanged');
		void Audit.xmppPeerClearanceChanged(peer, 'removed', previous.abacAttributes, null, actor);
	}

	/**
	 * Gives the remote users of a domain what their server is cleared for, then removes them from the rooms that no longer
	 * admit them (security-labels ADR SL-0003, R14).
	 */
	private async clearXmppUsers(domain: string, attributes: IAbacAttributeDefinition[] | undefined): Promise<void> {
		await Users.setXMPPUsersAbacAttributesByOrigin(domain, attributes);
		void this.evaluateRoomMembership().catch((err) =>
			logger.error({ msg: 'Failed to re-evaluate rooms after a peer clearance change', domain, err }),
		);
	}

	/**
	 * Decides a message a remote XMPP server sent into a room, before anything is done with it: the label it carries
	 * must be one of the active policy, the sending server must be cleared for it, then the room (security-labels R7,
	 * R8). An unlabelled message takes the room's default when labels are not required. A correction must keep the
	 * label of the message it `replaces` (R18). With labels off, any label is ignored (R4). A refusal is audited.
	 */
	async authorizeXmppMessage({
		labels,
		peerDomain,
		peerAttributes,
		rid,
		replaces,
	}: {
		labels: string[];
		peerDomain: string;
		peerAttributes?: IAbacAttributeDefinition[];
		rid: string;
		replaces?: string;
	}): Promise<XmppMessageDecision> {
		if (!this.securityLabelsOn()) {
			return { accept: true };
		}
		const room = await Rooms.findOneById<PeerRoom>(rid, { projection: PEER_ROOM_PROJECTION });
		let decision = room ? this.decodedPeerLabelDecision(labels, room, peerAttributes) : refusePeer('room-not-cleared');
		if (decision.accept && replaces && !(await this.keepsReplacedLabel(rid, replaces, decision.chosen?.label))) {
			decision = refusePeer('label-changed');
		}
		if (!decision.accept) {
			void Audit.xmppMessageRefused(peerDomain, room ? { _id: room._id, name: room.name } : null, decision.reason);
			return decision;
		}
		return { accept: true, ...(decision.chosen && { label: decision.chosen.label }) };
	}

	/**
	 * The remote XMPP domains, among `domains`, cleared for a label in XEP-0258 form; none when the label cannot be read
	 * or labels are unavailable (security-labels R10, R20).
	 */
	async permittedXmppPeers({
		label,
		peers,
	}: {
		label: string;
		peers: Array<{ domain: string; abacAttributes?: IAbacAttributeDefinition[] }>;
	}): Promise<string[]> {
		const policy = this.securityPolicy;
		const allowedForPeer = this.pdp?.labelAllowedForPeer?.bind(this.pdp);
		if (!this.securityLabelsOn() || !policy || !allowedForPeer) {
			return [];
		}
		let decoded: ISecurityLabel;
		try {
			decoded = decodeSecurityLabel(policy, label);
		} catch {
			return [];
		}
		return peers.filter(({ abacAttributes }) => allowedForPeer(decoded, abacAttributes).allowed).map(({ domain }) => domain);
	}

	/**
	 * Refuses a local member's label that the remote server their message goes to is not cleared for, with the reason a
	 * label the sender may not use gets (security-labels R11, R16). A room hosted here needs no such check: each server
	 * receives only what it is cleared for (R13).
	 */
	private async assertDestinationCleared(label: ISecurityLabel, room: PeerRoom): Promise<void> {
		const destination = xmppDestinationOf(room);
		if (!destination) {
			return;
		}
		const allowedForPeer = this.pdp?.labelAllowedForPeer?.bind(this.pdp);
		if (!allowedForPeer) {
			throw new AbacContractError(AbacErrorCode.SecurityLabelsUnavailable);
		}
		const peer = await XmppPeerClearances.findOneByDomain(destination);
		if (!allowedForPeer(label, peer?.abacAttributes).allowed) {
			throw new AbacContractError(AbacErrorCode.SecurityLabelNotCleared);
		}
	}

	/**
	 * A stored label in the XEP-0258 form it is sent in, with its marking in the policy's default language; none while
	 * labels are off or the label is not one of the active policy (security-labels R1, R20).
	 */
	async encodeXmppLabel(label: ISecurityLabel): Promise<string | undefined> {
		const policy = this.securityPolicy;
		if (!this.securityLabelsOn() || !policy) {
			return undefined;
		}
		try {
			return encodeSecurityLabel(policy, label);
		} catch (err) {
			logger.error({ msg: 'Failed to encode a security label for XMPP', err });
			return undefined;
		}
	}

	async areSecurityLabelsOn(): Promise<boolean> {
		return this.securityLabelsOn();
	}

	private securityLabelsOn(): boolean {
		return this.abacEnabled === true && this.messageLabelSettings.enabled && !!this.securityPolicy;
	}

	/** Whether a correction carries the label of the message it replaces; one that replaces nothing here changes nothing. */
	private async keepsReplacedLabel(rid: string, replaces: string, label: ISecurityLabel | undefined): Promise<boolean> {
		const original = await Messages.findOneById<Pick<IMessage, 'rid' | 'securityLabel'>>(replaces, {
			projection: { rid: 1, securityLabel: 1 },
		});
		if (!original || original.rid !== rid) {
			return true;
		}
		if (!original.securityLabel || !label) {
			return !original.securityLabel && !label;
		}
		return sameLabel(original.securityLabel, label);
	}

	/**
	 * The labels a remote server may use, as an XEP-0258 catalog: the policy's classifications that the server is cleared
	 * for and, in a room, that the room accepts, with the room's default marked (security-labels R19). None while labels
	 * are off or in a room that does not take them.
	 */
	async xmppLabelCatalog({
		rid,
		peerAttributes,
		lang,
	}: {
		rid?: string;
		peerAttributes?: IAbacAttributeDefinition[];
		lang?: string;
	}): Promise<Array<{ selector: string; default: boolean; label: string }> | undefined> {
		const policy = this.securityPolicy;
		const clearanceOf = this.pdp?.clearanceOf?.bind(this.pdp);
		if (!this.securityLabelsOn() || !policy || !clearanceOf) {
			return undefined;
		}
		const room = rid ? await Rooms.findOneById<PeerRoom>(rid, { projection: PEER_ROOM_PROJECTION }) : undefined;
		if (rid && (!room || !roomTakesSecurityLabels(room))) {
			return undefined;
		}
		const none = { policyId: policy.id, classifications: [], categories: [] };
		const limitsRoom = room?.abacAttributes?.some(({ key }) => key === CLASSIFICATION_ATTRIBUTE_KEY);
		const clearances = [clearanceOf(peerAttributes) ?? none, ...(limitsRoom ? [clearanceOf(room?.abacAttributes) ?? none] : [])];
		return buildCatalog(policy, defaultCatalogEntries(policy), clearances, { lang, defaultLabel: room?.securityLabels?.defaultLabel }).map(
			(item) => ({ selector: item.selector, default: item.default, label: encodeSecurityLabel(policy, item.label, { lang }) }),
		);
	}

	/**
	 * The label a room is marked with: its highest accepted classification, with no category. None while labels are off,
	 * and none for a room without a classification attribute unless `anyRoom` (security-labels R15, R21; FMN SREQ-60).
	 */
	private async roomMarkingLabel(rid: string, { anyRoom }: { anyRoom: boolean }): Promise<ISecurityLabel | undefined> {
		const policy = this.securityPolicy;
		const clearanceOf = this.pdp?.clearanceOf?.bind(this.pdp);
		if (!this.securityLabelsOn() || !policy || !clearanceOf) {
			return undefined;
		}
		const room = await Rooms.findOneById<PeerRoom>(rid, { projection: PEER_ROOM_PROJECTION });
		if (!room) {
			return undefined;
		}
		const limited = room.abacAttributes?.some(({ key }) => key === CLASSIFICATION_ATTRIBUTE_KEY);
		if (!limited && !anyRoom) {
			return undefined;
		}
		const accepted = limited ? (clearanceOf(room.abacAttributes)?.classifications ?? []) : undefined;
		const highest = policy.classifications
			.filter(({ lacv }) => !accepted || accepted.includes(lacv))
			.reduce<(typeof policy.classifications)[number] | undefined>(
				(top, next) => (!top || next.hierarchy > top.hierarchy ? next : top),
				undefined,
			);
		return highest && { policyId: policy.id, classification: highest.lacv, categories: [] };
	}

	/**
	 * The label a hosted room's subject is sent with, in XEP-0258 form: the highest classification the room accepts
	 * (security-labels R15, FMN SREQ-60). None while labels are off or in a room that does not take them.
	 */
	async xmppSubjectLabel(rid: string): Promise<string | undefined> {
		const room = await Rooms.findOneById<PeerRoom>(rid, { projection: PEER_ROOM_PROJECTION });
		if (!room?.securityLabels?.enabled) {
			return undefined;
		}
		const label = await this.roomMarkingLabel(rid, { anyRoom: true });
		return label && this.encodeXmppLabel(label);
	}

	/**
	 * The label the room header shows for a room with a classification attribute (security-labels R21).
	 */
	async roomHeaderLabel(rid: string): Promise<ISecurityLabel | undefined> {
		return this.roomMarkingLabel(rid, { anyRoom: false });
	}

	/**
	 * E1 then E2 for what a peer sent: its label, carried once or in each of the forms the peer used, which must all be
	 * the same label (security-labels R2, R23).
	 */
	private decodedPeerLabelDecision(
		labels: string[],
		room: PeerRoom,
		peerAttributes: IAbacAttributeDefinition[] | undefined,
	): PeerLabelDecision {
		const policy = this.securityPolicy;
		if (!policy) {
			return refusePeer('peer-not-cleared');
		}
		let sent: ISecurityLabel | undefined;
		try {
			sent = decodeMessageSecurityLabel(policy, labels);
		} catch {
			return refusePeer('invalid-label');
		}
		return this.peerLabelDecision(sent, room, peerAttributes);
	}

	/**
	 * E1 then E2 for a label a peer sent, or the default a peer's unlabelled message takes (security-labels R7, R8).
	 */
	private peerLabelDecision(
		sent: ISecurityLabel | undefined,
		room: PeerRoom,
		peerAttributes: IAbacAttributeDefinition[] | undefined,
	): PeerLabelDecision {
		const { pdp } = this;
		if (!pdp?.validateSecurityLabel || !pdp.labelAllowedForPeer || !pdp.labelAllowedInRoom) {
			return refusePeer('peer-not-cleared');
		}
		if (!roomTakesSecurityLabels(room)) {
			return sent ? refusePeer('room-not-cleared') : { accept: true };
		}
		if (!sent) {
			if (this.messageLabelSettings.required) {
				return refusePeer('no-label');
			}
			const fallback = this.peerDefaultLabel(room, peerAttributes);
			return { accept: true, ...(fallback && { chosen: fallback }) };
		}
		if (!pdp.validateSecurityLabel(sent).allowed) {
			return refusePeer('invalid-label');
		}
		if (!pdp.labelAllowedForPeer(sent, peerAttributes).allowed) {
			return refusePeer('peer-not-cleared');
		}
		if (!pdp.labelAllowedInRoom(sent, room).allowed) {
			return refusePeer('room-not-cleared');
		}
		return { accept: true, chosen: { label: sent, source: 'peer' } };
	}

	private peerDefaultLabel(room: PeerRoom, peerAttributes: IAbacAttributeDefinition[] | undefined): PeerLabel | undefined {
		const roomDefault = room.securityLabels?.defaultLabel;
		if (roomDefault) {
			const { policyId, classification, categories } = roomDefault;
			return { label: { policyId, classification, categories }, source: 'room-default' };
		}
		const mode = this.messageLabelSettings.workspaceDefault;
		const options = mode === 'none' ? undefined : this.pdp?.securityLabelOptions?.(room, { abacAttributes: peerAttributes });
		const label = options && mode !== 'none' ? workspaceDefaultLabel(options, mode) : undefined;
		return label && { label, source: 'workspace-default' };
	}

	/**
	 * The label a message from a remote XMPP user is stored under, decided as {@link authorizeXmppMessage} decides it,
	 * against the clearance of the server it came through: the room's host for a remote room, the user's own otherwise.
	 */
	private async labelXmppMessage(
		sent: ISecurityLabel | undefined,
		room: PeerRoom,
		sender: Pick<IUser, '_id' | 'username'>,
		senderDomain: string,
	): Promise<SecurityLabelledFields | undefined> {
		const peerDomain = room.xmppFederation?.role === 'remote-muc' ? room.xmppFederation.origin : senderDomain;
		const peer = await XmppPeerClearances.findOneByDomain(peerDomain);
		const decision = this.peerLabelDecision(sent, room, peer?.abacAttributes);
		if (!decision.accept) {
			throw new AbacContractError(peerRefusalCodes[decision.reason]);
		}
		const policy = this.securityPolicy;
		if (!decision.chosen || !policy) {
			return undefined;
		}
		const appliedAt = new Date();
		return {
			securityLabel: { ...decision.chosen.label, creationDateTime: sent?.creationDateTime ?? appliedAt },
			securityLabelMeta: {
				...(policy.version && { policyVersion: policy.version }),
				source: decision.chosen.source,
				appliedBy: { _id: sender._id, username: sender.username },
				appliedAt,
			},
			securityAccess: accessRequirement(policy, decision.chosen.label),
		};
	}

	/**
	 * Turns security labels on or off in a room and sets the label its senders start from, which must be valid under
	 * the active policy and within the room's clearance. Turning labels off drops the default, and works without a policy.
	 */
	async setRoomSecurityLabels(rid: string, { enabled, defaultLabel }: IRoomSecurityLabels, actor: AbacActor): Promise<void> {
		const { pdp } = this;
		if (enabled && (!this.securityPolicy || !pdp?.labelAllowedInRoom)) {
			throw new AbacContractError(AbacErrorCode.SecurityLabelsUnavailable);
		}

		const room = await getAbacRoom(rid);
		const next: IRoomSecurityLabels = { enabled, ...(enabled && defaultLabel && { defaultLabel }) };
		if (enabled) {
			assertRoomAcceptsAttributes(room, { securityPolicyActive: !!this.securityPolicy });
		}
		if (next.defaultLabel && pdp?.labelAllowedInRoom) {
			assertLabelCheck(pdp.labelAllowedInRoom(next.defaultLabel, room));
		}

		const change = roomSecurityLabelsChange(room.securityLabels, next);
		if (!change) {
			return;
		}

		const updated = await Rooms.setSecurityLabelsById(rid, next);
		void Audit.roomSecurityLabelsChanged({ _id: room._id, name: room.name }, change, room.securityLabels ?? null, next, actor);
		await Message.saveSystemMessage(roomSecurityLabelsMessages[change], rid, '', actor);

		if (updated) {
			this.broadcastRoomUpdate(updated);
		}
	}

	/**
	 * Decides the label of a new message: the one its sender chose, else the room's default, else the workspace's.
	 * A message quoting labelled messages carries a label covering all of them instead of a default, and a label its
	 * sender chose must cover them too. A message without a label is accepted only where labels are off, or not
	 * required. Returns nothing for a message that stays unlabelled.
	 */
	async labelMessage({
		label,
		sender,
		rid,
		quoted = [],
	}: {
		label?: unknown;
		sender: Pick<IUser, '_id' | 'username'>;
		rid: string;
		quoted?: ISecurityLabel[];
	}): Promise<SecurityLabelledFields | undefined> {
		const sent = readSentLabel(label);
		const room =
			this.abacEnabled && this.messageLabelSettings.enabled
				? await Rooms.findOneById<PeerRoom>(rid, { projection: PEER_ROOM_PROJECTION })
				: null;
		const xmppSender = room && (await Users.findOneById<Pick<IUser, 'xmppFederation'>>(sender._id, { projection: { xmppFederation: 1 } }));
		if (room && xmppSender?.xmppFederation) {
			return this.labelXmppMessage(sent, room, sender, xmppSender.xmppFederation.origin);
		}
		if (!room || !roomTakesSecurityLabels(room)) {
			if (sent) {
				throw new AbacContractError(AbacErrorCode.SecurityLabelsNotEnabledInRoom);
			}
			if (quoted.length) {
				throw new AbacContractError(AbacErrorCode.SecurityLabelQuoteNotAllowed);
			}
			return undefined;
		}

		const chosen = quoted.length ? this.quotingLabel(sent, quoted) : await this.chosenOrDefaultLabel(sent, room, sender._id);
		if (!chosen) {
			if (this.messageLabelSettings.required) {
				throw new AbacContractError(AbacErrorCode.SecurityLabelRequired);
			}
			return undefined;
		}

		await this.assertLabelAllowed({ label: chosen.label, senderId: sender._id, room });
		await this.assertDestinationCleared(chosen.label, room);
		const policy = this.securityPolicy;
		if (!policy) {
			throw new AbacContractError(AbacErrorCode.SecurityLabelsUnavailable);
		}

		const appliedAt = new Date();
		return {
			securityLabel: { ...chosen.label, creationDateTime: appliedAt },
			securityLabelMeta: {
				...(policy.version && { policyVersion: policy.version }),
				source: chosen.source,
				appliedBy: { _id: sender._id, username: sender.username },
				appliedAt,
			},
			securityAccess: accessRequirement(policy, chosen.label),
		};
	}

	/**
	 * Refuses an edit of a message that would weaken its label: a new text where labelled messages keep theirs, an
	 * editor not cleared for the label, or a quote the label does not cover.
	 */
	async assertMessageEditAllowed({
		label,
		editorId,
		quoted = [],
	}: {
		label?: ISecurityLabel;
		editorId: string;
		quoted?: ISecurityLabel[];
	}): Promise<void> {
		if (!label) {
			if (quoted.length) {
				throw new AbacContractError(AbacErrorCode.SecurityLabelQuoteNotAllowed);
			}
			return;
		}
		if (!this.messageLabelSettings.allowTextEdits) {
			throw new AbacContractError(AbacErrorCode.SecurityLabelEditNotAllowed);
		}

		const { permit, noAnswer } = await this.decideLabelAccess([editorId], label);
		if (noAnswer.length) {
			throw new AbacContractError(AbacErrorCode.SecurityLabelsUnavailable);
		}
		if (!permit.length) {
			throw new AbacContractError(AbacErrorCode.SecurityLabelNotCleared);
		}

		if (quoted.length) {
			const policy = this.securityPolicy;
			const covered = policy && combineLabels(policy, quoted);
			if (!policy || !covered || !dominates(policy, label, covered)) {
				throw new AbacContractError(AbacErrorCode.SecurityLabelQuoteNotAllowed);
			}
		}
	}

	private async chosenOrDefaultLabel(
		sent: ISecurityLabel | undefined,
		room: LabelledRoom,
		senderId: string,
	): Promise<{ label: ISecurityLabel; source: 'sender' | 'room-default' | 'workspace-default' } | undefined> {
		return sent ? { label: sent, source: 'sender' } : this.defaultMessageLabel(room, senderId);
	}

	private quotingLabel(sent: ISecurityLabel | undefined, quoted: ISecurityLabel[]): { label: ISecurityLabel; source: 'sender' | 'quote' } {
		const policy = this.securityPolicy;
		const covering = policy && combineLabels(policy, quoted);
		if (!policy || !covering || (sent && !dominates(policy, sent, covering))) {
			throw new AbacContractError(AbacErrorCode.SecurityLabelQuoteNotAllowed);
		}
		return sent ? { label: sent, source: 'sender' } : { label: covering, source: 'quote' };
	}

	private async defaultMessageLabel(
		room: LabelledRoom,
		senderId: string,
	): Promise<{ label: ISecurityLabel; source: 'room-default' | 'workspace-default' } | undefined> {
		const roomDefault = room.securityLabels?.defaultLabel;
		if (roomDefault) {
			const { policyId, classification, categories } = roomDefault;
			return { label: { policyId, classification, categories }, source: 'room-default' };
		}

		const mode = this.messageLabelSettings.workspaceDefault;
		if (mode === 'none') {
			return undefined;
		}
		const sender = (await Users.findOneById<Pick<IUser, 'abacAttributes'>>(senderId, { projection: { abacAttributes: 1 } })) ?? {};
		const options = this.pdp?.securityLabelOptions?.(room, sender);
		const label = options && workspaceDefaultLabel(options, mode);
		return label && { label, source: 'workspace-default' };
	}

	private async loadMessageLabelSettings(): Promise<void> {
		const [enabled, required, workspaceDefault, allowTextEdits] = await Promise.all([
			Settings.get<boolean>('ABAC_Security_Labels_Enabled'),
			Settings.get<boolean>('ABAC_Security_Labels_Required'),
			Settings.get<string>('ABAC_Security_Labels_Default_Room_Label'),
			Settings.get<boolean>('ABAC_Security_Labels_Allow_Text_Edits'),
		]);
		this.messageLabelSettings = {
			enabled: enabled === true,
			required: required !== false,
			workspaceDefault: isWorkspaceDefaultLabel(workspaceDefault) ? workspaceDefault : 'none',
			allowTextEdits: allowTextEdits !== false,
		};
	}

	private readonly instanceId = randomUUID();

	/**
	 * Brings the access requirement of labelled messages in line with a policy that replaced a version of itself.
	 * One instance claims the work at a time and saves its progress after each batch, so another instance resumes it if
	 * this one stops. Messages labelled under another policy keep their requirement and stay readable by no one.
	 */
	async recomputeSecurityAccess(batchSize = 500): Promise<number> {
		const policy = this.securityPolicy;
		if (!policy) {
			return 0;
		}
		const claimFor = () => new Date(Date.now() + 2 * 60_000);
		const claimed = await AbacSecurityPolicies.claimAccessRecompute(this.instanceId, new Date(), claimFor());
		if (claimed?.policyId !== policy.id || claimed.version !== policy.version) {
			return 0;
		}

		let lastMessageId = claimed.accessRecompute?.lastMessageId;
		let changed = 0;
		for (;;) {
			const batch = await Messages.findLabelledByPolicyAfterId(policy.id, lastMessageId, batchSize).toArray();
			if (!batch.length) {
				break;
			}
			const updates = batch.flatMap(({ _id, securityLabel, securityAccess }) => {
				if (!securityLabel) {
					return [];
				}
				const next = accessRequirement(policy, securityLabel);
				return JSON.stringify(next) === JSON.stringify(securityAccess) ? [] : [{ _id, securityAccess: next }];
			});
			await Messages.setSecurityAccessByIds(updates);
			changed += updates.length;
			lastMessageId = batch[batch.length - 1]._id;
			await AbacSecurityPolicies.saveAccessRecomputeProgress(claimed._id, lastMessageId, claimFor());
		}
		await AbacSecurityPolicies.finishAccessRecompute(claimed._id, new Date());
		return changed;
	}

	override async started(): Promise<void> {
		this.decisionCacheTimeout = await Settings.get<number>('Abac_Cache_Decision_Time_Seconds');

		const [abacEnabled, pdpType, attributeStore, restrictToOwnedAttributes, enforceAllRooms, requiredAttributes] = await Promise.all([
			Settings.get<boolean>('ABAC_Enabled'),
			Settings.get<string>('ABAC_PDP_Type'),
			Settings.get<string>('ABAC_Attribute_Store'),
			Settings.get<boolean>('ABAC_Restrict_To_Owned_Attributes'),
			Settings.get<boolean>('ABAC_Enforce_All_Rooms'),
			Settings.get<string[]>('ABAC_Required_Attributes'),
		]);

		this.abacEnabled = abacEnabled;
		await this.loadMessageLabelSettings();
		this.pdpTypeSetting = isAbacPdpType(pdpType) ? pdpType : undefined;
		this.attributeStoreSetting = isAbacAttributeStoreType(attributeStore) ? attributeStore : undefined;
		this.enforceAllRooms = enforceAllRooms;
		this.requiredAttributeKeys = new Set(requiredAttributes);

		if (pdpType !== 'virtru') {
			this.setPdpStrategy('local', restrictToOwnedAttributes);
			await this.loadSecurityPolicy();
			void this.recomputeSecurityAccess();
			return;
		}

		await this.loadVirtruPdpConfig();
		this.setPdpStrategy('virtru');
	}

	async addSubjectAttributes(user: IUser, ldapUser: ILDAPEntry, map: Record<string, string>): Promise<void> {
		if (!user?._id) {
			return;
		}

		const entries = Object.entries(map || {});

		const mergedMap = new Map<string, Set<string>>();
		for (const [ldapKey, abacKey] of entries) {
			const attr = extractAttribute(ldapUser, ldapKey, abacKey);
			if (!attr) {
				continue;
			}
			const existing = mergedMap.get(attr.key);
			if (!existing) {
				mergedMap.set(attr.key, new Set(attr.values));
				continue;
			}
			for (const v of attr.values) {
				existing.add(v);
			}
		}
		const finalAttributes = Array.from(mergedMap.entries()).map<IAbacAttributeDefinition>(([key, valuesSet]) => ({
			key,
			values: Array.from(valuesSet),
		}));

		if (!finalAttributes.length) {
			if (Array.isArray(user.abacAttributes) && user.abacAttributes.length) {
				const finalUser = await Users.unsetAbacAttributesById(user._id);
				await this.onSubjectAttributesChanged(finalUser, []);
				void Audit.subjectAttributeChanged([], { _id: user._id, username: user.username });
			}
			return;
		}

		const finalUser = await Users.setAbacAttributesById(user._id, finalAttributes);

		if (diffAttributeSets(user?.abacAttributes || [], finalAttributes).removed) {
			await this.onSubjectAttributesChanged(finalUser, finalAttributes);
		}

		const diff = diffAttributes(user?.abacAttributes, finalAttributes);
		if (diff.length) {
			void Audit.subjectAttributeChanged(diff, { _id: user._id, username: user.username });
		}
	}

	async addAbacAttribute(attribute: IAbacAttributeDefinition, actor: AbacActor): Promise<void> {
		if (!attribute.values.length) {
			throw new AbacInvalidAttributeValuesError();
		}

		try {
			await AbacAttributes.insertOne(attribute);
			void Audit.attributeCreated(attribute, actor);
		} catch (e) {
			if (e instanceof Error && e.message.includes('E11000')) {
				throw new AbacDuplicateAttributeKeyError();
			}
			throw e;
		}
	}

	async listAbacAttributes(
		filters?: { key?: string; values?: string; offset?: number; count?: number },
		actor?: AbacActor,
	): Promise<{
		attributes: Pick<IAbacAttribute, '_id' | 'key' | 'values'>[];
		offset: number;
		count: number;
		total: number;
	}> {
		return (await this.resolveAttributeStore()).list(actor, filters);
	}

	async listAbacAttributeKeys(actor?: AbacActor): Promise<string[]> {
		return (await this.resolveAttributeStore()).listAttributeKeys(actor);
	}

	async listAbacRooms(
		filters?: {
			offset?: number;
			count?: number;
			filter?: string;
			filterType?: 'all' | 'roomName' | 'attribute' | 'value';
		},
		actor?: AbacActor,
	): Promise<{
		rooms: Array<IRoom & IRoomAbacRedaction>;
		offset: number;
		count: number;
		total: number;
	}> {
		const offset = filters?.offset ?? 0;
		const limit = filters?.count ?? 25;

		const baseQuery: Document = {
			t: 'p',
			abacAttributes: { $exists: true, $ne: [] },
		};

		const { filter, filterType } = filters || {};

		if (filter?.trim().length) {
			const regex = new RegExp(escapeRegExp(filter.trim()), 'i');

			let condition: Document;

			switch (filterType) {
				case 'roomName':
					condition = { $or: [{ name: regex }, { fname: regex }] };
					break;
				case 'attribute':
					condition = { 'abacAttributes.key': regex };
					break;
				case 'value':
					condition = { 'abacAttributes.values': regex };
					break;
				case 'all':
				default:
					condition = {
						$or: [{ name: regex }, { fname: regex }, { 'abacAttributes.key': regex }, { 'abacAttributes.values': regex }],
					};
					break;
			}

			Object.assign(baseQuery, condition);
		}

		const { cursor, totalCount } = Rooms.findPaginated(baseQuery, {
			skip: offset,
			limit,
			sort: { name: 1 },
		});

		const rooms = await cursor.toArray();
		const scoped = actor ? await (await this.resolveAttributeStore()).scopeRoomsPage(rooms, actor) : rooms;

		return {
			rooms: scoped,
			offset,
			count: scoped.length,
			total: await totalCount,
		};
	}

	async scopeRoomsForAdmin<T extends Pick<IRoom, '_id' | 'abacAttributes'>>(
		rooms: T[],
		actor: AbacActor,
	): Promise<Array<T & IRoomAbacRedaction>> {
		return (await this.resolveAttributeStore()).scopeRoomsPage(rooms, actor);
	}

	async updateAbacAttributeById(_id: string, update: { key?: string; values?: string[] }, actor: AbacActor): Promise<void> {
		if (!update.key && !update.values) {
			return;
		}

		const existing = await AbacAttributes.findOneById(_id, { projection: { key: 1, values: 1 } });
		if (!existing) {
			throw new AbacAttributeNotFoundError();
		}

		if (update.values && !update.values.length) {
			throw new AbacInvalidAttributeValuesError();
		}

		const newKey = update.key ?? existing.key;
		const newValues = update.values ?? existing.values;

		const removedValues = existing.values.filter((v) => !newValues.includes(v));
		const keyChanged = newKey !== existing.key;

		const valuesToCheck = keyChanged ? existing.values : removedValues;

		if (keyChanged || valuesToCheck.length) {
			const inUse = await Rooms.isAbacAttributeInUse(existing.key, valuesToCheck.length ? valuesToCheck : existing.values);
			if (inUse) {
				throw new AbacAttributeInUseError();
			}
		}

		const modifier: UpdateFilter<IAbacAttribute> = {};
		if (update.key) {
			modifier.key = update.key;
		}
		if (update.values) {
			modifier.values = update.values;
		}

		if (!Object.keys(modifier).length) {
			return;
		}

		try {
			await AbacAttributes.updateOne({ _id }, { $set: modifier });
			void Audit.attributeUpdated(existing, modifier as IAbacAttributeDefinition, actor);
		} catch (e) {
			if (e instanceof Error && e.message.includes('E11000')) {
				throw new AbacDuplicateAttributeKeyError();
			}
			throw e;
		}
	}

	async deleteAbacAttributeById(_id: string, actor: AbacActor): Promise<void> {
		const existing = await AbacAttributes.findOneById(_id, { projection: { key: 1, values: 1 } });
		if (!existing) {
			throw new AbacAttributeNotFoundError();
		}

		const inUse = await Rooms.isAbacAttributeInUse(existing.key, existing.values);
		if (inUse) {
			throw new AbacAttributeInUseError();
		}

		await AbacAttributes.removeById(_id);
		void Audit.attributeDeleted(existing, actor);
	}

	async getAbacAttributeById(_id: string, _actor: AbacActor | undefined): Promise<{ key: string; values: string[] }> {
		const attribute = await AbacAttributes.findOneById(_id, { projection: { key: 1, values: 1 } });
		if (!attribute) {
			throw new AbacAttributeNotFoundError();
		}

		return {
			key: attribute.key,
			values: attribute.values || [],
		};
	}

	async isAbacAttributeInUseByKey(key: string): Promise<boolean> {
		const attribute = await AbacAttributes.findOneByKey(key, { projection: { values: 1 } });
		if (!attribute) {
			return false;
		}
		return Rooms.isAbacAttributeInUse(key, attribute.values || []);
	}

	private broadcastRoomUpdate(room: IRoom): void {
		void api.broadcast('watch.rooms', { clientAction: 'updated', room });
	}

	private async enforceCanModifyRoom(store: IAttributeStore, room: Pick<IRoom, '_id' | 'abacAttributes'>, actor: AbacActor): Promise<void> {
		if (await Authorization.hasPermission(actor._id, 'bypass-abac-store-validation')) {
			return;
		}
		await store.assertCanModifyRoom(room, actor);
	}

	private async enforceStoreValidation(store: IAttributeStore, attrs: IAbacAttributeDefinition[], actor: AbacActor): Promise<void> {
		if (await Authorization.hasPermission(actor._id, 'bypass-abac-store-validation')) {
			return;
		}
		await store.validateAssignable(attrs, actor);
	}

	async validateCreationAttributes(
		attributes: Record<string, string[]>,
		actor: AbacActor,
		{ creatorJoins }: { creatorJoins: boolean },
	): Promise<AbacCreationAttributesResult> {
		let normalized: IAbacAttributeDefinition[];
		let store: IAttributeStore;
		let bypassed: boolean;

		try {
			normalized = validateAndNormalizeAttributes(attributes, { unlimitedValues: this.attributeRules });
			if (!normalized.length) {
				throw new AbacInvalidAttributeValuesError();
			}
			this.assertOneLevelPerOrderedAttribute(normalized);

			await this.ensurePdpAvailable();
			store = await this.resolveAttributeStore();
			bypassed = await Authorization.hasPermission(actor._id, 'bypass-abac-store-validation');
		} catch (err) {
			return toCreationDenial(err, 'invalid');
		}

		const authorityFirst = this.pdpType === 'local';

		// Local PDP: a creator who does not hold a value must not learn whether it is defined.
		let authority = !bypassed && authorityFirst ? await this.checkCreatorAuthority(normalized, actor, store) : undefined;
		if (authority && !authority.allowed) {
			return authority;
		}

		if (this.definesAttributesLocally(store)) {
			try {
				await ensureAttributeDefinitionsExist(normalized);
			} catch (err) {
				return toCreationDenial(err, 'invalid');
			}
		}

		// Virtru PDP: asked only after the existence check, so undefined attributes never reach Virtru.
		if (!bypassed && !authorityFirst) {
			authority = await this.checkCreatorAuthority(normalized, actor, store);
			if (!authority.allowed) {
				return authority;
			}
		}

		if (creatorJoins && !authority?.creatorAdmitted) {
			try {
				await this.assertPdpPermitsCreator(normalized, actor);
			} catch (err) {
				return this.toCheckDenial(err, 'creator-not-admitted', 'ABAC creator admission check failed');
			}
		}

		return { allowed: true, attributes: normalized };
	}

	private toCheckDenial(err: unknown, reason: 'not-entitled' | 'creator-not-admitted', msg: string): CreationDenial {
		if (!(err instanceof AbacError)) {
			logger.error({ msg, err });
			return { allowed: false, reason: 'unavailable', code: AbacErrorCode.PdpUnavailable };
		}

		return toCreationDenial(err, reason);
	}

	private async checkCreatorAuthority(
		attributes: IAbacAttributeDefinition[],
		actor: AbacActor,
		store: IAttributeStore,
	): Promise<{ allowed: true; creatorAdmitted: boolean } | CreationDenial> {
		try {
			if (!this.definesAttributesLocally(store)) {
				await store.validateAssignable(attributes, actor);
				return { allowed: true, creatorAdmitted: false };
			}

			const authority = await this.pdp?.assertCreatorMayAssign(attributes, actor);
			if (!authority) {
				throw new PdpUnavailableError();
			}

			return { allowed: true, ...authority };
		} catch (err) {
			return this.toCheckDenial(err, 'not-entitled', 'ABAC creator authority check failed');
		}
	}

	private async assertPdpPermitsCreator(attributes: IAbacAttributeDefinition[], actor: AbacActor): Promise<void> {
		if (!this.pdp) {
			throw new PdpUnavailableError();
		}

		await this.pdp.checkUsernamesMatchAttributes([actor.username], attributes, { _id: 'room-creation' });
	}

	async listAssignableAttributes(actor: AbacActor): Promise<IAbacAssignableAttribute[]> {
		const store = await this.resolveAttributeStore();
		if (!this.definesAttributesLocally(store)) {
			return sortByKey(toAttributeDefinitions(await store.entitlementsOf(actor)));
		}

		const definitions = await listAttributeDefinitions();
		if (await Authorization.hasPermission(actor._id, 'bypass-abac-store-validation')) {
			return this.withRules(sortByKey(definitions));
		}

		if (!this.pdp) {
			throw new PdpUnavailableError();
		}

		return this.withRules(sortByKey((await this.pdp.filterAssignableAttributes?.(definitions, actor)) ?? definitions));
	}

	/** Refuses an ordered attribute given more than one level. */
	private assertOneLevelPerOrderedAttribute(attributes: IAbacAttributeDefinition[]): void {
		const several = findOrderedWithSeveralValues(attributes, this.attributeRules);
		if (several.length) {
			throw new AbacInvalidAttributeValuesError({ attributes: several });
		}
	}

	/** Adds to each attribute the rule its values are met by, for attributes that have one. */
	private withRules(attributes: IAbacAttributeDefinition[]): IAbacAssignableAttribute[] {
		return attributes.map((attribute) => {
			const rule = this.attributeRules.get(attribute.key)?.rule;
			return rule ? { ...attribute, rule } : attribute;
		});
	}

	/**
	 * Records the attributes a room was created with and, when it was created with labels on, that they are on.
	 */
	async auditRoomAttributesAtCreation(
		room: Pick<IRoom, '_id' | 'name' | 'securityLabels'> & Required<Pick<IRoom, 'abacAttributes'>>,
		actor: AbacActor,
		app?: MinimalApp,
	): Promise<void> {
		const bypassed = await Authorization.hasPermission(actor._id, 'bypass-abac-store-validation');
		await Audit.objectAttributeChanged(
			{ _id: room._id, name: room.name },
			[],
			room.abacAttributes,
			'created',
			actor,
			bypassed ? 'store-validation-bypassed' : 'api',
			app,
		);
		if (room.securityLabels?.enabled) {
			await Audit.roomSecurityLabelsChanged({ _id: room._id, name: room.name }, 'enabled', null, room.securityLabels, actor);
		}
	}

	async auditRoomAttributesRemoved(room: Pick<IRoom, '_id' | 'name' | 'abacAttributes'>, actor: AbacActor): Promise<void> {
		if (!room.abacAttributes?.length) {
			return;
		}

		await Audit.objectAttributesRemoved({ _id: room._id, name: room.name }, room.abacAttributes, actor);
	}

	async previewCreationMembers(
		usernames: string[],
		attributes: Record<string, string[]>,
		actor: AbacActor,
		{ creatorJoins }: { creatorJoins: boolean },
	): Promise<AbacMembershipPreviewResult> {
		const validation = await this.validateCreationAttributes(attributes, actor, { creatorJoins });
		if (!validation.allowed) {
			return validation;
		}

		const projection = { _id: 1, username: 1, name: 1, emails: 1 };
		const [creator, named] = await Promise.all([
			Users.findOneById(actor._id, { projection }),
			Users.findUsersByUsernames(usernames, { projection }).toArray(),
		]);
		const others = named.filter(({ _id }) => _id !== actor._id);
		const subjects = creator ? [creator, ...others] : others;

		let evaluation: Evaluation;
		try {
			if (!this.pdp) {
				throw new PdpUnavailableError();
			}
			evaluation = await this.pdp.evaluateSubjectsAgainstAttributes(subjects, validation.attributes, { _id: 'room-creation' });
		} catch (err) {
			logger.error({ msg: 'ABAC membership preview failed', err });
			return { allowed: false, reason: 'unavailable', code: AbacErrorCode.PdpUnavailable };
		}

		void Audit.membershipEvaluated(
			validation.attributes,
			others.map(({ _id, username }) => ({ _id, username })),
			actor,
		);

		const members = new Map(
			subjects.filter(({ _id }) => creatorJoins || _id !== actor._id).map(({ _id, username, name }) => [_id, { _id, username, name }]),
		);
		const toMembers = (ids: string[]) => ids.flatMap((id) => members.get(id) ?? []);

		return {
			allowed: true,
			preview: {
				compliant: toMembers(evaluation.compliant),
				nonCompliant: toMembers(evaluation.nonCompliant),
				inconclusive: toMembers(evaluation.inconclusive),
				creator: verdictOf(evaluation, actor._id),
			},
		};
	}

	private async limitsToAssignableValues(grant: AbacRoomAttributesGrant, actor: AbacActor): Promise<boolean> {
		return grant === 'edit-room-abac-attributes' && !(await Authorization.hasPermission(actor._id, 'bypass-abac-store-validation'));
	}

	async listRoomAssignableAttributes(rid: string, actor: AbacActor, grant: AbacRoomAttributesGrant): Promise<IAbacAssignableAttribute[]> {
		const store = await this.resolveAttributeStore();
		if (!this.definesAttributesLocally(store)) {
			return sortByKey(toAttributeDefinitions(await store.entitlementsOf(actor)));
		}

		const definitions = await listAttributeDefinitions();
		if (!(await this.limitsToAssignableValues(grant, actor))) {
			return this.withRules(sortByKey(definitions));
		}

		if (!this.pdp) {
			throw new PdpUnavailableError();
		}

		const room = await getAbacRoom(rid);
		return this.withRules(sortByKey((await this.pdp.filterAssignableAttributes?.(definitions, actor, room.abacAttributes)) ?? definitions));
	}

	private async assertRoomAttributesAssignable(
		store: IAttributeStore,
		room: IRoom,
		attributes: Record<string, string[]>,
		actor: AbacActor,
		grant: AbacRoomAttributesGrant,
	): Promise<IAbacAttributeDefinition[]> {
		await this.enforceCanModifyRoom(store, room, actor);

		const normalized = validateAndNormalizeAttributes(attributes, { unlimitedValues: this.attributeRules });
		this.assertOneLevelPerOrderedAttribute(normalized);

		if (grant === 'edit-room-abac-attributes') {
			await this.assertKeepsRequiredAttributes(room, normalized);
		}

		await this.enforceStoreValidation(store, normalized, actor);

		if (await this.limitsToAssignableValues(grant, actor)) {
			if (!this.pdp) {
				throw new PdpUnavailableError();
			}
			const unassignable = (await this.pdp.findUnassignableValues?.(normalized, actor, room.abacAttributes)) ?? [];
			if (unassignable.length) {
				throw new AbacContractError(AbacErrorCode.AttributeNotAssignable, { attributes: unassignable });
			}
		}

		return normalized;
	}

	private async assertKeepsRequiredAttributes(room: IRoom, next: IAbacAttributeDefinition[]): Promise<void> {
		if (!this.enforceAllRooms || !this.requiredAttributeKeys.size) {
			return;
		}

		if (!next.length) {
			if (room.abacAttributes?.length) {
				throw new AbacContractError(AbacErrorCode.RoomAttributesCleared);
			}
			return;
		}

		const kept = new Set(next.map(({ key }) => key));

		const removed = (room.abacAttributes ?? [])
			.filter(({ key, values }) => this.requiredAttributeKeys.has(key) && values.length && !kept.has(key))
			.map(({ key }) => key);

		if (removed.length) {
			throw new AbacContractError(AbacErrorCode.RequiredAttributesRemoved, { keys: removed });
		}
	}

	private changeNeedsEvaluation(previous: IAbacAttributeDefinition[], next: IAbacAttributeDefinition[]): boolean {
		const tightened = this.attributeRules.size ? requirementsTightened(previous, next, this.attributeRules) : undefined;
		return this.pdp?.needsEvaluation({ ...diffAttributeSets(previous, next), tightened }) ?? false;
	}

	async previewRoomMembers(
		rid: string,
		attributes: Record<string, string[]>,
		actor: AbacActor,
		page: AbacRoomMembershipPreviewPage,
		grant: AbacRoomAttributesGrant,
	): Promise<IAbacRoomMembershipPreview> {
		await this.ensurePdpAvailable();
		const room = await getAbacRoom(rid);
		assertRoomAcceptsAttributes(room, { securityPolicyActive: !!this.securityPolicy });
		const store = await this.resolveAttributeStore();
		const normalized = await this.assertRoomAttributesAssignable(store, room, attributes, actor, grant);

		const evaluatedAgainst = this.changeNeedsEvaluation(room.abacAttributes || [], normalized) ? normalized : [];
		const firstPage = !page.after && !page.filter;

		let preview: IAbacRoomMembershipPreview;
		try {
			const evaluated = evaluatedAgainst.length
				? await this.pdp?.previewRoomMembers(room, evaluatedAgainst, page)
				: await previewRetainingEveryone(rid, { ...page, count: PREVIEW_SCAN_LIMIT });
			if (!evaluated) {
				throw new PdpUnavailableError();
			}

			const editor = firstPage && (await Users.findOneByIdAndRoomId<PreviewSubject>(actor._id, rid, PREVIEW_READ_OPTIONS));
			const editorEvaluation = editor && (await this.pdp?.evaluateSubjectsAgainstAttributes([editor], evaluatedAgainst, room));
			if (editor && !editorEvaluation) {
				throw new PdpUnavailableError();
			}

			preview = {
				...evaluated,
				count: evaluated.members.length,
				...(editor && editorEvaluation && { editor: verdictOf(editorEvaluation, editor._id) }),
			};
		} catch (err) {
			logger.error({ msg: 'ABAC room membership preview failed', rid, err });
			throw new PdpUnavailableError();
		}

		return { ...preview, members: await withRoomRoles(rid, preview.members) };
	}

	async setRoomAbacAttributes(
		rid: string,
		attributes: Record<string, string[]>,
		actor: AbacActor,
		grant: AbacRoomAttributesGrant,
	): Promise<void> {
		await this.ensurePdpAvailable();
		const room = await getAbacRoom(rid);
		const store = await this.resolveAttributeStore();

		if (!Object.keys(attributes).length) {
			if (!room.abacAttributes?.length) {
				return;
			}

			if (grant === 'edit-room-abac-attributes') {
				await this.assertRoomAttributesAssignable(store, room, attributes, actor, grant);
			}

			await Rooms.unsetAbacAttributesById(rid);
			void Audit.objectAttributesRemoved({ _id: room._id, name: room.name }, room.abacAttributes, actor);
			this.broadcastRoomUpdate({ ...room, abacAttributes: undefined });
			return;
		}

		assertRoomAcceptsAttributes(room, { securityPolicyActive: !!this.securityPolicy });
		const normalized = await this.assertRoomAttributesAssignable(store, room, attributes, actor, grant);

		const updated = await Rooms.setAbacAttributesById(rid, normalized);
		void Audit.objectAttributeChanged({ _id: room._id, name: room.name }, room.abacAttributes || [], normalized, 'updated', actor);

		if (updated) {
			this.broadcastRoomUpdate(updated);
		}

		const previous: IAbacAttributeDefinition[] = room.abacAttributes || [];
		if (this.changeNeedsEvaluation(previous, normalized)) {
			await this.onRoomAttributesChanged(room, updated?.abacAttributes ?? normalized, actor);
		}
	}

	async updateRoomAbacAttributeValues(rid: string, key: string, values: string[], actor: AbacActor): Promise<void> {
		await this.ensurePdpAvailable();
		const room = await getAbacRoom(rid);
		assertRoomAcceptsAttributes(room, { securityPolicyActive: !!this.securityPolicy });
		const store = await this.resolveAttributeStore();

		await this.enforceCanModifyRoom(store, room, actor);

		const previous: IAbacAttributeDefinition[] = room.abacAttributes || [];

		const existingIndex = previous.findIndex((a) => a.key === key);
		const isNewKey = existingIndex === -1;
		if (isNewKey && previous.length >= MAX_ABAC_ATTRIBUTE_KEYS) {
			throw new AbacInvalidAttributeValuesError();
		}

		this.assertOneLevelPerOrderedAttribute([{ key, values }]);
		await this.enforceStoreValidation(store, [{ key, values }], actor);

		if (isNewKey) {
			await Rooms.updateSingleAbacAttributeValuesById(rid, key, values);
			void Audit.objectAttributeChanged(
				{ _id: room._id, name: room.name },
				room.abacAttributes || [],
				[{ key, values }],
				'key-added',
				actor,
			);
			const next = [...previous, { key, values }];

			this.broadcastRoomUpdate({ ...room, abacAttributes: next });

			await this.onRoomAttributesChanged(room, next, actor);
			return;
		}

		const prevValues = previous[existingIndex].values;

		if (prevValues.length === values.length && prevValues.every((v, i) => v === values[i])) {
			return;
		}

		const updated = await Rooms.updateAbacAttributeValuesArrayFilteredById(rid, key, values);
		void Audit.objectAttributeChanged(
			{ _id: room._id, name: room.name },
			room.abacAttributes || [],
			[{ key, values }],
			'key-updated',
			actor,
		);

		if (updated) {
			this.broadcastRoomUpdate(updated);
		}

		if (this.changeNeedsEvaluation([previous[existingIndex]], [{ key, values }])) {
			const next = previous.map((a, i) => (i === existingIndex ? { key, values } : a));
			await this.onRoomAttributesChanged(room, next, actor);
		}
	}

	async removeRoomAbacAttribute(rid: string, key: string, actor: AbacActor): Promise<void> {
		await this.ensurePdpAvailable();

		const room = await getAbacRoom(rid);
		const store = await this.resolveAttributeStore();

		await this.enforceCanModifyRoom(store, room, actor);

		const previous: IAbacAttributeDefinition[] = room.abacAttributes || [];
		const exists = previous.some((a) => a.key === key);
		if (!exists) {
			return;
		}

		// if is the last attribute, just remove all
		if (previous.length === 1) {
			await Rooms.unsetAbacAttributesById(rid);
			void Audit.objectAttributesRemoved({ _id: room._id, name: room.name }, previous, actor);

			this.broadcastRoomUpdate({ ...room, abacAttributes: undefined });

			return;
		}

		await Rooms.removeAbacAttributeByRoomIdAndKey(rid, key);
		const next = previous.filter((a) => a.key !== key);
		void Audit.objectAttributeRemoved({ _id: room._id, name: room.name }, previous, next, 'key-removed', actor);

		this.broadcastRoomUpdate({ ...room, abacAttributes: next });

		if (this.changeNeedsEvaluation(previous, next)) {
			await this.onRoomAttributesChanged(room, next, actor);
		}
	}

	async addRoomAbacAttributeByKey(rid: string, key: string, values: string[], actor: AbacActor): Promise<void> {
		await this.ensurePdpAvailable();

		const room = await getAbacRoom(rid);
		assertRoomAcceptsAttributes(room, { securityPolicyActive: !!this.securityPolicy });
		const store = await this.resolveAttributeStore();

		await this.enforceCanModifyRoom(store, room, actor);

		this.assertOneLevelPerOrderedAttribute([{ key, values }]);
		await this.enforceStoreValidation(store, [{ key, values }], actor);

		const previous: IAbacAttributeDefinition[] = room.abacAttributes || [];
		if (previous.some((a) => a.key === key)) {
			throw new AbacDuplicateAttributeKeyError();
		}

		if (previous.length >= MAX_ABAC_ATTRIBUTE_KEYS) {
			throw new AbacInvalidAttributeValuesError();
		}

		const updated = await Rooms.insertAbacAttributeIfNotExistsById(rid, key, values);
		const next = updated?.abacAttributes || [...previous, { key, values }];

		void Audit.objectAttributeChanged({ _id: room._id, name: room.name }, previous, next, 'key-added', actor);

		this.broadcastRoomUpdate({ ...room, abacAttributes: next });

		await this.onRoomAttributesChanged(room, next, actor);
	}

	async replaceRoomAbacAttributeByKey(rid: string, key: string, values: string[], actor: AbacActor): Promise<void> {
		await this.ensurePdpAvailable();

		const room = await getAbacRoom(rid);
		assertRoomAcceptsAttributes(room, { securityPolicyActive: !!this.securityPolicy });
		const store = await this.resolveAttributeStore();

		await this.enforceCanModifyRoom(store, room, actor);

		this.assertOneLevelPerOrderedAttribute([{ key, values }]);
		await this.enforceStoreValidation(store, [{ key, values }], actor);

		const exists = room?.abacAttributes?.find((a) => a.key === key);

		if (exists) {
			const updated = await Rooms.updateAbacAttributeValuesArrayFilteredById(rid, key, values);

			void Audit.objectAttributeChanged(
				{ _id: room._id, name: room.name },
				room.abacAttributes || [],
				updated?.abacAttributes || [],
				'key-updated',
				actor,
			);

			if (updated) {
				this.broadcastRoomUpdate(updated);
			}

			if (this.changeNeedsEvaluation([exists], [{ key, values }])) {
				await this.onRoomAttributesChanged(room, updated?.abacAttributes || [], actor);
			}

			return;
		}

		if (room?.abacAttributes?.length === MAX_ABAC_ATTRIBUTE_KEYS) {
			throw new AbacInvalidAttributeValuesError();
		}

		const updated = await Rooms.insertAbacAttributeIfNotExistsById(rid, key, values);
		const nextAttributes = updated?.abacAttributes || [...(room.abacAttributes || []), { key, values }];
		void Audit.objectAttributeChanged({ _id: room._id, name: room.name }, room.abacAttributes || [], nextAttributes, 'key-added', actor);

		this.broadcastRoomUpdate({ ...room, abacAttributes: nextAttributes });

		await this.onRoomAttributesChanged(room, updated?.abacAttributes || [], actor);
	}

	private shouldUseCache(userSub: { abacLastTimeChecked?: Date }): boolean {
		return (
			this.decisionCacheTimeout > 0 &&
			!!userSub.abacLastTimeChecked &&
			Date.now() - userSub.abacLastTimeChecked.getTime() < this.decisionCacheTimeout * 1000
		);
	}

	async canAccessObject(
		room: Pick<IRoom, '_id' | 't' | 'teamId' | 'prid' | 'abacAttributes'>,
		user: Pick<IUser, '_id'>,
		action: AbacAccessOperation,
		objectType: AbacObjectType,
	) {
		// We may need this flex for phase 2, but for now only ROOM/READ is supported
		if (objectType !== AbacObjectType.ROOM) {
			throw new AbacUnsupportedObjectTypeError();
		}

		if (action !== AbacAccessOperation.READ) {
			throw new AbacUnsupportedOperationError();
		}

		if (!user?._id || !room?.abacAttributes?.length) {
			return false;
		}

		if (!this.pdp) {
			return false;
		}

		const userSub = await Subscriptions.findOneByRoomIdAndUserId(room._id, user._id, { projection: { abacLastTimeChecked: 1 } });
		if (!userSub) {
			return false;
		}

		if (this.shouldUseCache(userSub)) {
			logger.debug({ msg: 'Using cached ABAC decision', userId: user._id, roomId: room._id });
			return true;
		}

		if (!(await this.pdp.isAvailable())) {
			return false;
		}

		let decision: { granted: boolean; userToRemove?: IUser };
		try {
			decision = await this.pdp.canAccessObject(room, user);
		} catch (err) {
			logger.error({ msg: 'PDP canAccessObject failed', userId: user._id, roomId: room._id, err });
			return false;
		}

		if (decision.userToRemove) {
			await this.removeUserFromRoom(room, decision.userToRemove, 'realtime-policy-eval');
		}

		if (decision.granted) {
			await Subscriptions.setAbacLastTimeCheckedByUserIdAndRoomId(user._id, room._id, new Date());
		}

		return decision.granted;
	}

	async checkUsernamesMatchAttributes(usernames: string[], attributes: IAbacAttributeDefinition[], object: IRoom): Promise<void> {
		if (!usernames.length || !attributes.length || !this.pdp) {
			return;
		}

		await this.ensurePdpAvailable();
		await this.pdp.checkUsernamesMatchAttributes(usernames, attributes, object);

		void Audit.objectAccessGranted(
			usernames.map((username) => ({ subject: { username }, object: { _id: object._id, name: object.name } })),
		);
	}

	async filterUsersAllowedInRoom(
		userIds: string[],
		room: Pick<IRoom, '_id' | 'name' | 'abacAttributes'>,
		options?: { audit?: boolean },
	): Promise<string[]> {
		const result = await this.evaluateUsersAllowedInRoom(userIds, room, options);

		return result.allowed ? result.userIds : [];
	}

	async evaluateUsersAllowedInRoom(
		userIds: string[],
		room: Pick<IRoom, '_id' | 'name' | 'abacAttributes'>,
		options?: { audit?: boolean },
	): Promise<AbacUsersAllowedInRoomResult> {
		const attributes = room.abacAttributes ?? [];
		if (!userIds.length || !attributes.length) {
			return { allowed: true, userIds };
		}

		if (!(await this.pdp?.isAvailable())) {
			logger.warn({ msg: 'PDP unavailable, no user admitted to the ABAC room', rid: room._id });
			return { allowed: false, reason: 'unavailable', code: AbacErrorCode.PdpUnavailable };
		}

		try {
			const subjects = await Users.findByIds(userIds, { projection: { _id: 1, username: 1, emails: 1 } }).toArray();
			const evaluation = await this.pdp?.evaluateSubjectsAgainstAttributes(subjects, attributes, room);
			const allowed = new Set(evaluation?.compliant);

			if (options?.audit !== false) {
				void Audit.objectAccessGranted(
					subjects
						.filter(({ _id }) => allowed.has(_id))
						.map(({ _id, username }) => ({ subject: { _id, username }, object: { _id: room._id, name: room.name } })),
				);
			}

			return { allowed: true, userIds: userIds.filter((id) => allowed.has(id)) };
		} catch (err) {
			logger.error({ msg: 'Failed to evaluate users against the ABAC room', rid: room._id, err });
			return { allowed: false, reason: 'unavailable', code: AbacErrorCode.PdpUnavailable };
		}
	}

	async filterRoomsAllowedForUser(
		userId: string,
		rooms: Pick<IRoom, '_id' | 'name' | 'abacAttributes'>[],
		options?: { refreshAttributes?: boolean; audit?: boolean },
	): Promise<string[]> {
		if (!rooms.length) {
			return [];
		}

		if (!(await this.pdp?.isAvailable())) {
			logger.warn({ msg: 'PDP unavailable, no ABAC room admits the user', uid: userId });
			return [];
		}

		if (options?.refreshAttributes) {
			try {
				await this.pdp?.refreshSubjectAttributes([userId]);
			} catch (err) {
				logger.error({ msg: 'Failed to refresh the user attributes before evaluating the ABAC rooms', uid: userId, err });
			}
		}

		try {
			const subject = await Users.findOneById<Pick<IUser, '_id' | 'username' | 'emails' | 'abacAttributes'>>(userId, {
				projection: { _id: 1, username: 1, emails: 1, abacAttributes: 1 },
			});
			if (!subject) {
				return [];
			}

			const evaluation = await this.pdp?.evaluateSubjectAgainstRooms(subject, rooms);
			const permitted = new Set(evaluation?.compliant);
			const granted = rooms.filter(({ _id }) => permitted.has(_id));

			if (options?.audit !== false) {
				void Audit.objectAccessGranted(
					granted.map((room) => ({
						subject: { _id: subject._id, username: subject.username },
						object: { _id: room._id, name: room.name },
					})),
				);
			}

			return granted.map(({ _id }) => _id);
		} catch (err) {
			logger.error({ msg: 'Failed to evaluate the ABAC rooms for the user', uid: userId, err });
			return [];
		}
	}

	private pdpType: AbacPdpType = 'local';

	private async ensurePdpAvailable(): Promise<void> {
		if (!(await this.pdp?.isAvailable())) {
			throw new PdpUnavailableError();
		}
	}

	private async removeUserFromRoom(
		room: AtLeast<IRoom, '_id'>,
		user: IUser,
		reason: AbacAuditReason,
		skipSystemMessage = false,
	): Promise<boolean> {
		return Room.removeUserFromRoom(room._id, user, {
			skipAppPreEvents: true,
			customSystemMessage: 'abac-removed-user-from-room' as const,
			skipSystemMessage,
		})
			.then(() => {
				void Audit.actionPerformed(
					{ _id: user._id, username: user.username },
					{ _id: room._id, name: room.name },
					reason,
					'revoked-object-access',
					this.pdpType,
				);
				return true;
			})
			.catch((err) => {
				logger.error({
					msg: 'Failed to remove user from ABAC room',
					rid: room._id,
					userId: user._id,
					err,
					reason,
				});
				return false;
			});
	}

	protected async onRoomAttributesChanged(
		room: AtLeast<IRoom, '_id' | 't' | 'teamMain' | 'abacAttributes'>,
		newAttributes: IAbacAttributeDefinition[],
		actor?: AbacActor,
	): Promise<void> {
		const rid = room._id;
		if (!newAttributes?.length) {
			// When a room has no ABAC attributes, it becomes a normal private group and no user removal is necessary
			logger.warn({
				msg: 'Room ABAC attributes removed. Room is not abac managed anymore',
				rid,
			});

			return;
		}

		if (!this.pdp) {
			return;
		}

		try {
			const nonCompliantUsers = await this.pdp.onRoomAttributesChanged(room, newAttributes);

			if (!nonCompliantUsers.length) {
				return;
			}

			const summarizedBy = actor && nonCompliantUsers.length >= MASS_REMOVAL_SUMMARY_THRESHOLD ? actor : undefined;

			const removed = await Promise.all(
				nonCompliantUsers.map((user) => limit(() => this.removeUserFromRoom(room, user, 'room-attributes-change', !!summarizedBy))),
			);

			const removedCount = removed.filter(Boolean).length;
			if (summarizedBy && removedCount) {
				try {
					await Message.saveSystemMessage('abac-removed-users-from-room', rid, String(removedCount), summarizedBy);
				} catch (err) {
					logger.error({ msg: 'Failed to save ABAC mass-removal summary message', rid, removedCount, err });
				}
			}
		} catch (err) {
			logger.error({
				msg: 'Failed to re-evaluate room subscriptions after ABAC attributes changed',
				rid,
				err,
			});
		}
	}

	protected async onSubjectAttributesChanged(user: IUser | null, _next: IAbacAttributeDefinition[]): Promise<void> {
		if (!user?._id || !Array.isArray(user.__rooms) || !user.__rooms.length || !this.pdp) {
			return;
		}

		if (!(await this.pdp.isAvailable())) {
			return;
		}

		try {
			const nonCompliantRooms = await this.pdp.onSubjectAttributesChanged(user, _next);

			if (!nonCompliantRooms.length) {
				return;
			}

			await Promise.all(nonCompliantRooms.map((room) => limit(() => this.removeUserFromRoom(room, user, 'ldap-sync'))));
		} catch (err) {
			logger.error({
				msg: 'Failed to query and remove user from non-compliant ABAC rooms',
				err,
			});
		}
	}

	async getPDPHealth(): Promise<void> {
		if (!this.pdp) {
			logger.warn({ msg: 'ABAC PDP health check: no PDP configured' });
			throw new PdpHealthCheckError('ABAC_PDP_Health_No_PDP');
		}

		await this.pdp.getHealthStatus();
	}

	async evaluateRoomMembership(): Promise<void> {
		if (!this.pdp || !(await this.pdp.isAvailable())) {
			return;
		}

		const abacRooms = await Rooms.findAllPrivateRoomsWithAbacAttributes({
			projection: { _id: 1, name: 1, t: 1, teamMain: 1, abacAttributes: 1 },
		}).toArray();

		if (!abacRooms.length) {
			return;
		}

		const abacRoomById = Object.fromEntries(abacRooms.map((room) => [room._id, room]));
		const abacRoomIds = abacRooms.map((room) => room._id);

		const users = Users.findActiveByRoomIds(abacRoomIds, {
			projection: { _id: 1, emails: 1, username: 1, __rooms: 1 },
		});

		const entries = (
			await users
				.map((user) => {
					const rooms = (user.__rooms ?? []).map((rid) => abacRoomById[rid]).filter(Boolean);
					return rooms.length ? { user, rooms } : null;
				})
				.toArray()
		).filter(isTruthy);

		if (!entries.length) {
			return;
		}

		try {
			const nonCompliant = await this.pdp.evaluateUserRooms(entries);

			// TODO: this should be in a persistent queue
			await Promise.all(nonCompliant.map(({ user, room }) => limit(() => this.removeUserFromRoom(room, user as IUser, 'virtru-pdp-sync'))));
		} catch (err) {
			logger.error({ msg: 'Failed to evaluate room membership', err });
		}
	}

	async reevaluateUsers(identifiers: AbacUserIdentifiers): Promise<void> {
		if (!this.pdp || !(await this.pdp.isAvailable())) {
			return;
		}

		const users = await Users.findUsersByIdentifiers(identifiers, {
			projection: { _id: 1, emails: 1, username: 1, __rooms: 1 },
		}).toArray();

		if (!users.length) {
			return;
		}

		try {
			const nonCompliant = await this.pdp.reevaluateUsers(users);
			if (Array.isArray(nonCompliant) && nonCompliant.length) {
				await Promise.all(nonCompliant.map(({ user, room }) => limit(() => this.removeUserFromRoom(room, user as IUser, 'api'))));
			}
		} catch (err) {
			logger.error({ msg: 'Failed to reevaluate users', err });
			throw err;
		}
	}
}

export { LocalPDP, VirtruPDP } from './pdp';
export type { IPolicyDecisionPoint, VirtruPDPConfig } from './pdp';
export { PdpHealthCheckError, getPdpHealthErrorCode, AbacAttributeStoreExternalError, AbacErrorCode, AbacContractError } from './errors';
export { buildRoomClassificationBanner, parseClassificationBannersConfig } from './classification-banner/engine';
export type { ClassificationBannersConfig } from './classification-banner/types';

export default AbacService;
