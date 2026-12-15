import type { ISecurityLabel } from '@rocket.chat/core-typings';

import {
	decodeBoundSecurityLabel,
	decodeMessageSecurityLabel as decodeBoundMessageSecurityLabel,
	decodeConfidentialityLabel as decodeBoundConfidentialityLabel,
	encodeBoundSecurityLabel,
	encodeConfidentialityLabel as encodeBoundConfidentialityLabel,
} from './boundSecurityLabel';
import type { SecurityPolicy } from '../policy/types';

export { DEFAULT_MAX_LABEL_BYTES, XEP_0258_NAMESPACE } from './constants';

export type EncodeSecurityLabelOptions = {
	/** Language of the display marking; the policy's untagged markings fill what it does not define */
	lang?: string;
};

export type DecodeSecurityLabelOptions = {
	maxBytes?: number;
};

/**
 * Writes a label of the active policy as an XEP-0258 `<securitylabel>`: the display marking the policy gives it, then
 * the ADatP-4774 label inside `<label>`. Provisional until G3.
 */
export const encodeSecurityLabel = (policy: SecurityPolicy, label: ISecurityLabel, options: EncodeSecurityLabelOptions = {}): string =>
	encodeBoundSecurityLabel(policy, label, options);

/**
 * Reads the label a message carries, as an XEP-0258 `<securitylabel>` or a STANAG 4778 `<BindingData>`, as a label
 * of the active policy; the sender's display marking and any equivalent labels are ignored. Throws a
 * `LabelCodecError` on anything it cannot read as such a label. Provisional until G3.
 */
export const decodeSecurityLabel = (policy: SecurityPolicy, xml: string, options: DecodeSecurityLabelOptions = {}): ISecurityLabel =>
	decodeBoundSecurityLabel(policy, xml, options);

/**
 * Reads the label of a message that carries it once, or once in each of the XEP-0258 and STANAG 4778 forms, the two
 * being the same label; nothing for a message that carries none. Throws a `LabelCodecError` otherwise.
 * Provisional until G3.
 */
export const decodeMessageSecurityLabel = (
	policy: SecurityPolicy,
	xmls: string[],
	options: DecodeSecurityLabelOptions = {},
): ISecurityLabel | undefined => decodeBoundMessageSecurityLabel(policy, xmls, options);

/**
 * Writes a label of the active policy as a bare ADatP-4774 label, for payloads that carry one outside XEP-0258.
 */
export const encodeConfidentialityLabel = (policy: SecurityPolicy, label: ISecurityLabel): string =>
	encodeBoundConfidentialityLabel(policy, label);

/**
 * Reads a bare ADatP-4774 label as a label of the active policy, as strictly as {@link decodeSecurityLabel}.
 */
export const decodeConfidentialityLabel = (policy: SecurityPolicy, xml: string, options: DecodeSecurityLabelOptions = {}): ISecurityLabel =>
	decodeBoundConfidentialityLabel(policy, xml, options);
