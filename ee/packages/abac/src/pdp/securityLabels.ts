import type {
	IAbacAttributeDefinition,
	IRoom,
	ISecurityClearance,
	ISecurityLabel,
	ISecurityReaderAccess,
	SecurityLabelDescription,
	SecurityLabelOptions,
} from '@rocket.chat/core-typings';
import {
	CLASSIFICATION_ATTRIBUTE_KEY,
	attributesFromPolicy,
	canAccess,
	categoryKey,
	clearanceFromAttributes,
	displayMarking,
	labelDetails,
	labelOptions,
	readerAccess,
	validateLabel,
} from '@rocket.chat/security-labels';
import type { SecurityPolicy, SpifAttribute } from '@rocket.chat/security-labels';

import type { EvaluableSubject, LabelAccessDecision, LabelCheck } from './types';

const limitsLabels = (room: Pick<IRoom, 'abacAttributes'>): boolean =>
	Boolean(room.abacAttributes?.some(({ key }) => key === CLASSIFICATION_ATTRIBUTE_KEY));

/**
 * The active security policy with the ABAC attributes generated from it, as the local PDP evaluates labels.
 */
export class LabelDecisions {
	private readonly attributes: SpifAttribute[];

	constructor(readonly policy: SecurityPolicy) {
		this.attributes = attributesFromPolicy(policy);
	}

	clearanceOf(attributes: IAbacAttributeDefinition[] | undefined): ISecurityClearance | undefined {
		return clearanceFromAttributes(this.policy, attributes, this.attributes);
	}

	validate(label: ISecurityLabel): LabelCheck {
		const violations = validateLabel(this.policy, label);
		return violations.length ? { allowed: false, reason: 'invalid-label', violations } : { allowed: true };
	}

	/**
	 * Every reader is denied an invalid label or one under another policy; each other reader is permitted only when
	 * their own attributes, read as a clearance, cover the label.
	 */
	decide(subjects: EvaluableSubject[], label: ISecurityLabel): LabelAccessDecision {
		const ids = subjects.map(({ _id }) => _id);
		if (!this.validate(label).allowed) {
			return { permit: [], deny: ids, noAnswer: [] };
		}
		const decision: LabelAccessDecision = { permit: [], deny: [], noAnswer: [] };
		for (const subject of subjects) {
			const clearance = this.clearanceOf(subject.abacAttributes);
			(clearance && canAccess(this.policy, label, clearance) ? decision.permit : decision.deny).push(subject._id);
		}
		return decision;
	}

	readerAccessOf(attributes: IAbacAttributeDefinition[] | undefined): ISecurityReaderAccess {
		const clearance = this.clearanceOf(attributes);
		return readerAccess(clearance ? [clearance] : []);
	}

	/**
	 * A room limits labels only through a classification attribute; without one, each reader is still checked.
	 */
	allowedInRoom(label: ISecurityLabel, room: Pick<IRoom, 'abacAttributes'>): LabelCheck {
		const validity = this.validate(label);
		if (!validity.allowed) {
			return validity;
		}
		if (!limitsLabels(room)) {
			return { allowed: true };
		}
		const roomClearance = this.clearanceOf(room.abacAttributes);
		return roomClearance && canAccess(this.policy, label, roomClearance)
			? { allowed: true }
			: { allowed: false, reason: 'not-allowed-in-room' };
	}

	allowedForPeer(label: ISecurityLabel, peerAttributes: IAbacAttributeDefinition[] | undefined): LabelCheck {
		const validity = this.validate(label);
		if (!validity.allowed) {
			return validity;
		}
		const peerClearance = this.clearanceOf(peerAttributes);
		return peerClearance && canAccess(this.policy, label, peerClearance)
			? { allowed: true }
			: { allowed: false, reason: 'peer-not-cleared' };
	}

	/**
	 * What a label may be composed of in a room, by a sender when one is given: someone without a clearance may compose
	 * nothing, while a room limits labels only as {@link allowedInRoom} does. A room that limits labels offers only the
	 * values its own attributes hold, informative ones included, even though those grant nothing. A message bound for a
	 * remote server is limited by that server's clearance too, and a server without one takes nothing.
	 */
	optionsIn(
		room: Pick<IRoom, 'abacAttributes'>,
		sender: Pick<EvaluableSubject, 'abacAttributes'> | undefined,
		lang?: string,
		peer?: { abacAttributes?: IAbacAttributeDefinition[] },
	): SecurityLabelOptions {
		const none: ISecurityClearance = { policyId: this.policy.id, classifications: [], categories: [] };
		const clearances = [
			...(sender ? [this.clearanceOf(sender.abacAttributes) ?? none] : []),
			...(peer ? [this.clearanceOf(peer.abacAttributes) ?? none] : []),
			...(limitsLabels(room) ? [this.clearanceOf(room.abacAttributes) ?? none] : []),
		];
		const options = labelOptions(this.policy, clearances, { lang });
		if (!limitsLabels(room)) {
			return options;
		}
		const informative = this.informativeHeldBy(room);
		return {
			...options,
			tags: options.tags
				.map((tag) => ({
					...tag,
					categories: tag.categories.filter((category) => category.tagType !== 'informative' || informative.has(categoryKey(category))),
				}))
				.filter(({ categories }) => categories.length),
		};
	}

	private informativeHeldBy(room: Pick<IRoom, 'abacAttributes'>): Set<string> {
		return new Set(
			this.attributes.flatMap(({ key, rule, source, values, lacvs }) => {
				if (rule !== 'informative' || source.kind !== 'tag') {
					return [];
				}
				const held = new Set(room.abacAttributes?.filter((attribute) => attribute.key === key).flatMap((attribute) => attribute.values));
				return values.flatMap((value, index) =>
					held.has(value) ? [categoryKey({ tagSetId: source.tagSetId, tagType: source.tagType, lacv: lacvs[index] })] : [],
				);
			}),
		);
	}

	describe(label: ISecurityLabel, lang?: string): SecurityLabelDescription {
		return {
			valid: this.validate(label).allowed,
			marking: displayMarking(this.policy, label, { lang }),
			portionMarking: displayMarking(this.policy, label, { lang, location: 'portion' }),
			details: labelDetails(this.policy, label, { lang }),
		};
	}
}
