import type { IMessage, ISecurityLabel, SecurityLabelDescription } from '@rocket.chat/core-typings';

/** The classification of a label the policy cannot describe, so an export never leaves a labelled message unmarked. */
const rawClassification = (label: ISecurityLabel): string => `${label.policyId} ${label.classification}`;

const labelKey = ({ policyId, classification, categories }: ISecurityLabel): string =>
	JSON.stringify([policyId, classification, categories.map(({ tagSetId, tagType, lacv }) => `${tagSetId}|${tagType}|${lacv}`).sort()]);

/**
 * Names each message's classification by its display marking, as the room accounting of an export asks
 * (fmn-spiral-6 accounting R4). Each distinct label is described once.
 */
export const createMessageClassifier = (describe: (label: ISecurityLabel) => Promise<SecurityLabelDescription>) => {
	const markings = new Map<string, Promise<string>>();

	return (message: Pick<IMessage, 'securityLabel'>): Promise<string | undefined> => {
		const label = message.securityLabel;
		if (!label) {
			return Promise.resolve(undefined);
		}
		const key = labelKey(label);
		let marking = markings.get(key);
		if (!marking) {
			marking = describe(label).then(
				(description) => description.marking.text || rawClassification(label),
				() => rawClassification(label),
			);
			markings.set(key, marking);
		}
		return marking;
	};
};
