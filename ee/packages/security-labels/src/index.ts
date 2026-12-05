export { canAccess, clearanceForPolicy } from './accessControl';
export { attributesFromPolicy, CLASSIFICATION_ATTRIBUTE_KEY, clearanceFromAttributes } from './attributes';
export type { SpifAttribute, SpifAttributeRule, SpifAttributeSource } from './attributes';
export { accessRequirement, meetsRequirement, readerAccess } from './accessRequirement';
export { buildCatalog, defaultCatalogEntries, sameLabel } from './catalog';
export { asConfidentialityLabel, STANAG_4774_NAMESPACE, unsignedBinder } from './codec/binder';
export type { LabelBinder } from './codec/binder';
export {
	DEFAULT_MAX_LABEL_BYTES,
	decodeConfidentialityLabel,
	decodeSecurityLabel,
	encodeConfidentialityLabel,
	encodeSecurityLabel,
	XEP_0258_NAMESPACE,
} from './codec/securityLabelElement';
export type { DecodeSecurityLabelOptions, EncodeSecurityLabelOptions } from './codec/securityLabelElement';
export { combineLabels, dominates } from './dominance';
export { labelDetails } from './labelDetails';
export { labelOptions } from './labelOptions';
export type { CatalogEntry } from './catalog';
export { LabelCodecError, SpifError, UnknownPolicyError } from './errors';
export type { LabelCodecErrorCode, SpifErrorCode } from './errors';
export { displayMarking } from './marking/displayMarking';
export type { DisplayMarkingOptions } from './marking/displayMarking';
export { checkSpif, replacementRefusal, summarizePolicy } from './policy/checkSpif';
export { describePolicy } from './policy/describePolicy';
export type { SpifCheck, SpifCheckError } from './policy/checkSpif';
export { DEFAULT_MAX_SPIF_BYTES, parseSpif, SPIF_NAMESPACE } from './policy/parseSpif';
export type { ParseSpifOptions } from './policy/parseSpif';
export { PolicyRegistry } from './policy/PolicyRegistry';
export { categoryKey } from './policy/types';
export type {
	CategoryRequirement,
	Marking,
	MarkingLocation,
	MarkingPhrase,
	Markings,
	SecurityCategoryDefinition,
	SecurityCategoryTagDefinition,
	SecurityCategoryTagSetDefinition,
	SecurityClassificationDefinition,
	SecurityPolicy,
	SpifSummary,
	SpifWarning,
} from './policy/types';
export { validateLabel } from './validateLabel';
export type { LabelViolation } from './validateLabel';
