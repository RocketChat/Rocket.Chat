import type { IAbacAttributeDefinition, IRoom, ISecurityClearance, ISecurityLabel, ISecurityReaderAccess } from '@rocket.chat/core-typings';
import {
	CLASSIFICATION_ATTRIBUTE_KEY,
	attributesFromPolicy,
	canAccess,
	clearanceFromAttributes,
	readerAccess,
	validateLabel,
} from '@rocket.chat/security-labels';
import type { SecurityPolicy, SpifAttribute } from '@rocket.chat/security-labels';

import type { EvaluableSubject, LabelAccessDecision, LabelCheck } from './types';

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
		if (!room.abacAttributes?.some(({ key }) => key === CLASSIFICATION_ATTRIBUTE_KEY)) {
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
}
