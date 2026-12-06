import type { SecurityCategory, SecurityCategoryTagType } from '@rocket.chat/core-typings';
import { DOMParser } from '@xmldom/xmldom';
import type { Element } from '@xmldom/xmldom';

import { SpifError } from '../errors';
import { categoryKey } from './types';
import type {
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
	SpifWarning,
} from './types';
import { defaultClassificationColor } from '../marking/colors';

export const SPIF_NAMESPACE = 'http://www.xmlspif.org/spif';
const XML_NAMESPACE = 'http://www.w3.org/XML/1998/namespace';

export const DEFAULT_MAX_SPIF_BYTES = 5 * 1024 * 1024;

export type ParseSpifOptions = {
	maxBytes?: number;
	onWarning?: (warning: SpifWarning) => void;
};

type CategoryReference = { tagSetRef: string; tagType: SecurityCategoryTagType; lacv?: string; line?: number };
type RequirementReference = { operation: CategoryRequirement['operation']; references: CategoryReference[] };
type Tally = { unknownMarkingCodes: number };

const schemaError = (message: string, element?: Element): SpifError => new SpifError('schema', message, element?.lineNumber);

const lineAt = (text: string, index: number): number => text.slice(0, index).split('\n').length;

const lineOfParserContext = (context: unknown): number | undefined => {
	const line = (context as { locator?: { lineNumber?: unknown } } | undefined)?.locator?.lineNumber;
	return typeof line === 'number' ? line : undefined;
};

const childElements = (parent: Element, localName: string): Element[] =>
	Array.from(parent.childNodes).filter(
		(node): node is Element =>
			node.nodeType === node.ELEMENT_NODE && (node as Element).namespaceURI === SPIF_NAMESPACE && (node as Element).localName === localName,
	);

const childElement = (parent: Element, localName: string): Element | undefined => childElements(parent, localName)[0];

const countForeignElements = (element: Element): number =>
	Array.from(element.childNodes).reduce((count, node) => {
		if (node.nodeType !== node.ELEMENT_NODE) return count;
		const child = node as Element;
		return count + (child.namespaceURI === SPIF_NAMESPACE ? countForeignElements(child) : 1);
	}, 0);

const requiredAttribute = (element: Element, name: string): string => {
	const value = element.getAttribute(name);
	if (value === null || value.trim() === '') {
		throw schemaError(`<${element.localName}> is missing the "${name}" attribute`, element);
	}
	return value.trim();
};

const optionalAttribute = (element: Element, name: string): string | undefined => element.getAttribute(name)?.trim() || undefined;

const booleanAttribute = (element: Element, name: string): boolean => optionalAttribute(element, name) === 'true';

const integerAttribute = (element: Element, name: string): number => {
	const raw = requiredAttribute(element, name);
	if (!/^\d+$/.test(raw)) {
		throw schemaError(`<${element.localName}> has a non-integer "${name}": ${raw}`, element);
	}
	return Number(raw);
};

const languageOf = (element: Element): string => element.getAttributeNS(XML_NAMESPACE, 'lang') ?? element.getAttribute('xml:lang') ?? '';

const parseTagType = (element: Element): SecurityCategoryTagType => {
	const tagType = requiredAttribute(element, 'tagType');
	switch (tagType) {
		case 'restrictive':
		case 'permissive':
			return tagType;
		case 'tagType7':
			return 'informative';
		case 'enumerated': {
			const enumType = requiredAttribute(element, 'enumType');
			if (enumType === 'restrictive') return 'enumeratedRestrictive';
			if (enumType === 'permissive') return 'enumeratedPermissive';
			throw schemaError(`Unsupported enumType: ${enumType}`, element);
		}
		default:
			throw schemaError(`Unsupported tagType: ${tagType}`, element);
	}
};

/**
 * Schema 2.x is the only one this parser reads; a SPIF that names no version is read as 2.x.
 */
const readSchemaVersion = (root: Element): string | undefined => {
	const schemaVersion = optionalAttribute(root, 'schemaVersion');
	if (schemaVersion !== undefined && schemaVersion.split('.')[0] !== '2') {
		throw new SpifError(
			'unsupported-schema-version',
			`SPIF schema version ${schemaVersion} is not supported; this server reads 2.x`,
			root.lineNumber,
		);
	}
	return schemaVersion;
};

/** The marking codes that name where a marking goes; a `markingQualifier` may name only these */
const locationCodes: Record<string, MarkingLocation[]> = {
	pageTop: ['pageTop'],
	pageBottom: ['pageBottom'],
	pageTopBottom: ['pageTop', 'pageBottom'],
	documentStart: ['documentStart'],
	documentEnd: ['documentEnd'],
	portionMarking: ['portion'],
};

const markingCodes: Record<string, (phrase: MarkingPhrase, locations: Set<MarkingLocation>) => void> = {
	...Object.fromEntries(
		Object.entries(locationCodes).map(([code, named]) => [
			code,
			(_: MarkingPhrase, locations: Set<MarkingLocation>) => named.forEach((location) => locations.add(location)),
		]),
	),
	noMarkingDisplay: (phrase) => {
		phrase.noMarkingDisplay = true;
	},
	noNameDisplay: (phrase) => {
		phrase.noNameDisplay = true;
	},
	suppressClassName: (phrase) => {
		phrase.suppressClassName = true;
	},
	replacePolicy: (phrase) => {
		phrase.replacePolicy = true;
	},
};

const parseMarkings = (holder: Element, tally: Tally): Markings => {
	const markings: Markings = new Map();
	const markingFor = (lang: string): Marking => {
		const existing = markings.get(lang);
		if (existing) return existing;
		const created: Marking = { phrases: [], qualifiers: [] };
		markings.set(lang, created);
		return created;
	};

	for (const data of childElements(holder, 'markingData')) {
		const phrase: MarkingPhrase = {
			phrase: data.getAttribute('phrase') ?? undefined,
			noMarkingDisplay: false,
			noNameDisplay: false,
			suppressClassName: false,
			replacePolicy: false,
		};
		const locations = new Set<MarkingLocation>();
		const appliers = childElements(data, 'code').map((code) => markingCodes[code.textContent?.trim() ?? '']);
		if (appliers.some((apply) => !apply)) {
			tally.unknownMarkingCodes++;
			continue;
		}
		appliers.forEach((apply) => apply(phrase, locations));
		if (locations.size) {
			phrase.locations = [...locations];
		}
		markingFor(languageOf(data)).phrases.push(phrase);
	}

	for (const qualifierGroup of childElements(holder, 'markingQualifier')) {
		const markingCode = qualifierGroup.getAttribute('markingCode');
		const locations = markingCode === null || !Object.hasOwn(locationCodes, markingCode) ? undefined : locationCodes[markingCode];
		if (markingCode !== null && !locations) {
			tally.unknownMarkingCodes++;
			continue;
		}
		for (const qualifier of childElements(qualifierGroup, 'qualifier')) {
			const text = qualifier.getAttribute('markingQualifier');
			const code = qualifier.getAttribute('qualifierCode');
			if (text === null || (code !== 'prefix' && code !== 'suffix' && code !== 'separator')) {
				continue;
			}
			markingFor(languageOf(qualifier)).qualifiers.push({ code, text, ...(locations && { locations }) });
		}
	}

	return markings;
};

const parseCategoryReference = (element: Element): CategoryReference => ({
	tagSetRef: requiredAttribute(element, 'tagSetRef'),
	tagType: parseTagType(element),
	lacv: booleanAttribute(element, 'all') ? undefined : optionalAttribute(element, 'lacv'),
	line: element.lineNumber,
});

const parseRequirementReferences = (holder: Element): RequirementReference[] =>
	childElements(holder, 'requiredCategory').map((required) => {
		const operation = requiredAttribute(required, 'operation');
		if (operation !== 'onlyOne' && operation !== 'oneOrMore' && operation !== 'all') {
			throw schemaError(`Unsupported requiredCategory operation: ${operation}`, required);
		}
		return { operation, references: childElements(required, 'categoryGroup').map(parseCategoryReference) };
	});

const checkInput = (xml: string, maxBytes: number): void => {
	if (!xml.trim()) {
		throw new SpifError('empty', 'The file is empty');
	}
	const bytes = new TextEncoder().encode(xml).length;
	if (bytes > maxBytes) {
		throw new SpifError('oversize', `The file is ${bytes} bytes; the limit is ${maxBytes}`);
	}
	if (!xml.replace(/^﻿/, '').trimStart().startsWith('<')) {
		throw new SpifError('wrong-type', 'The file is not XML');
	}
	const doctype = /<!DOCTYPE/i.exec(xml);
	if (doctype) {
		throw new SpifError('schema', 'SPIF documents may not declare a DOCTYPE', lineAt(xml, doctype.index));
	}
};

const parseXml = (xml: string) => {
	let failure: { message: string; line?: number } | undefined;
	try {
		return new DOMParser({
			onError: (level, message, context) => {
				if (level === 'warning') return;
				failure ??= { message, line: lineOfParserContext(context) };
				throw new SpifError('schema', message);
			},
		}).parseFromString(xml, 'text/xml');
	} catch (error) {
		throw new SpifError('schema', failure?.message ?? (error instanceof Error ? error.message : String(error)), failure?.line);
	}
};

const fillMissingColors = (classifications: SecurityClassificationDefinition[]): number => {
	const ranked = [...classifications].sort((a, b) => a.hierarchy - b.hierarchy);
	const missing = ranked.filter(({ colorFromSpif }) => !colorFromSpif);
	ranked.forEach((classification, rank) => {
		if (!classification.colorFromSpif) {
			classification.color = defaultClassificationColor(rank, ranked.length);
		}
	});
	return missing.length;
};

/**
 * Parses an Open XML SPIF into the policy the engine evaluates labels against.
 * Throws a {@link SpifError} carrying a stable code on anything it cannot interpret, so a broken policy never
 * loads half-applied; reports what it accepted but changed or ignored through `onWarning`.
 */
export const parseSpif = (xml: string, { maxBytes = DEFAULT_MAX_SPIF_BYTES, onWarning }: ParseSpifOptions = {}): SecurityPolicy => {
	checkInput(xml, maxBytes);
	const document = parseXml(xml);

	const root = document.documentElement;
	if (root?.namespaceURI !== SPIF_NAMESPACE || root.localName !== 'SPIF') {
		throw new SpifError('wrong-type', `The file is not a SPIF: the root element must be <SPIF> in the ${SPIF_NAMESPACE} namespace`);
	}
	const schemaVersion = readSchemaVersion(root);

	const policyIdElement = childElement(root, 'securityPolicyId');
	if (!policyIdElement) {
		throw schemaError('SPIF has no <securityPolicyId>', root);
	}

	const tally: Tally = { unknownMarkingCodes: 0 };
	const classifications: SecurityClassificationDefinition[] = [];
	const classificationsByLacv = new Map<number, SecurityClassificationDefinition>();
	const classificationsByName = new Map<string, SecurityClassificationDefinition>();
	const classificationsByHierarchy = new Map<number, SecurityClassificationDefinition>();
	const pendingRequirements: Array<{ target: CategoryRequirement[]; references: RequirementReference[] }> = [];
	const pendingExclusions: Array<{ target: SecurityCategory[]; references: CategoryReference[] }> = [];

	for (const element of childElements(childElement(root, 'securityClassifications') ?? root, 'securityClassification')) {
		const color = optionalAttribute(element, 'color');
		const classification: SecurityClassificationDefinition = {
			name: requiredAttribute(element, 'name'),
			lacv: integerAttribute(element, 'lacv'),
			hierarchy: integerAttribute(element, 'hierarchy'),
			color: color ?? '',
			colorFromSpif: color !== undefined,
			obsolete: booleanAttribute(element, 'obsolete'),
			requiredCategories: [],
			markings: parseMarkings(element, tally),
		};
		if (classificationsByLacv.has(classification.lacv) || classificationsByName.has(classification.name)) {
			throw schemaError(`Duplicate securityClassification: ${classification.name} (${classification.lacv})`, element);
		}
		const sameLevel = classificationsByHierarchy.get(classification.hierarchy);
		if (sameLevel) {
			throw new SpifError(
				'duplicate-hierarchy',
				`${sameLevel.name} and ${classification.name} share hierarchy ${classification.hierarchy}`,
				element.lineNumber,
			);
		}
		classifications.push(classification);
		classificationsByLacv.set(classification.lacv, classification);
		classificationsByName.set(classification.name, classification);
		classificationsByHierarchy.set(classification.hierarchy, classification);
		pendingRequirements.push({ target: classification.requiredCategories, references: parseRequirementReferences(element) });
	}

	if (!classifications.length) {
		throw new SpifError('no-classifications', 'SPIF declares no securityClassification');
	}

	const tagSets: SecurityCategoryTagSetDefinition[] = [];
	const tagSetsByRef = new Map<string, SecurityCategoryTagSetDefinition>();
	const categoriesByKey = new Map<string, SecurityCategoryDefinition>();

	for (const tagSetElement of childElements(childElement(root, 'securityCategoryTagSets') ?? root, 'securityCategoryTagSet')) {
		const tagSet: SecurityCategoryTagSetDefinition = {
			name: requiredAttribute(tagSetElement, 'name'),
			id: requiredAttribute(tagSetElement, 'id'),
			tags: [],
		};
		if (tagSets.some(({ id, name }) => id === tagSet.id || name === tagSet.name)) {
			throw schemaError(`Duplicate securityCategoryTagSet: ${tagSet.name} (${tagSet.id})`, tagSetElement);
		}

		for (const tagElement of childElements(tagSetElement, 'securityCategoryTag')) {
			const tag: SecurityCategoryTagDefinition = {
				name: requiredAttribute(tagElement, 'name'),
				tagType: parseTagType(tagElement),
				singleSelection: booleanAttribute(tagElement, 'singleSelection'),
				categories: [],
				markings: parseMarkings(tagElement, tally),
			};

			for (const categoryElement of childElements(tagElement, 'tagCategory')) {
				const category: SecurityCategoryDefinition = {
					tagSetId: tagSet.id,
					tagType: tag.tagType,
					lacv: requiredAttribute(categoryElement, 'lacv'),
					name: requiredAttribute(categoryElement, 'name'),
					tagName: tag.name,
					tagSetName: tagSet.name,
					obsolete: booleanAttribute(categoryElement, 'obsolete'),
					excludedClassifications: childElements(categoryElement, 'excludedClass').map((excluded) => {
						const name = excluded.textContent?.trim() ?? '';
						const classification = classificationsByName.get(name);
						if (!classification) {
							throw schemaError(`excludedClass references an unknown classification: ${name}`, excluded);
						}
						return classification.lacv;
					}),
					excludedCategories: [],
					requiredCategories: [],
					markings: parseMarkings(categoryElement, tally),
				};
				if (new Set(category.excludedClassifications).size !== category.excludedClassifications.length) {
					throw schemaError(`Duplicate excludedClass in ${tagSet.name}: ${category.name}`, categoryElement);
				}
				const key = categoryKey(category);
				if (categoriesByKey.has(key)) {
					throw schemaError(`Duplicate tagCategory in ${tagSet.name}: ${category.tagType} ${category.lacv}`, categoryElement);
				}
				categoriesByKey.set(key, category);
				tag.categories.push(category);
				pendingRequirements.push({ target: category.requiredCategories, references: parseRequirementReferences(categoryElement) });
				pendingExclusions.push({
					target: category.excludedCategories,
					references: childElements(categoryElement, 'excludedCategory').map(parseCategoryReference),
				});
			}
			tagSet.tags.push(tag);
		}

		tagSets.push(tagSet);
		tagSetsByRef.set(tagSet.id, tagSet);
		tagSetsByRef.set(tagSet.name, tagSet);
	}

	const resolve = ({ tagSetRef, tagType, lacv, line }: CategoryReference): SecurityCategory[] => {
		const tagSet = tagSetsByRef.get(tagSetRef);
		if (!tagSet) {
			throw new SpifError('schema', `Reference to an unknown securityCategoryTagSet: ${tagSetRef}`, line);
		}
		if (lacv === undefined) {
			return tagSet.tags
				.filter((tag) => tag.tagType === tagType)
				.flatMap(({ categories }) => categories.map(({ tagSetId, lacv }) => ({ tagSetId, tagType, lacv })));
		}
		const reference = { tagSetId: tagSet.id, tagType, lacv };
		if (!categoriesByKey.has(categoryKey(reference))) {
			throw new SpifError('schema', `Reference to an unknown tagCategory in ${tagSet.name}: ${tagType} ${lacv}`, line);
		}
		return [reference];
	};

	for (const { target, references } of pendingRequirements) {
		target.push(...references.map(({ operation, references }) => ({ operation, categoryGroups: references.map(resolve) })));
	}
	for (const { target, references } of pendingExclusions) {
		target.push(...references.flatMap(resolve));
	}

	const policy: SecurityPolicy = {
		id: requiredAttribute(policyIdElement, 'id'),
		name: requiredAttribute(policyIdElement, 'name'),
		version: optionalAttribute(root, 'version'),
		schemaVersion,
		classifications,
		tagSets,
		markings: parseMarkings(root, tally),
		classificationsByLacv,
		categoriesByKey,
	};

	const missingColors = fillMissingColors(classifications);
	const foreignElements = countForeignElements(root);
	const warnings: SpifWarning[] = [
		{ code: 'missing-colour', count: missingColors, message: `${missingColors} classifications have no colour; default colours are used` },
		{ code: 'unknown-extension', count: foreignElements, message: `${foreignElements} extension elements were ignored` },
		{
			code: 'unknown-marking-code',
			count: tally.unknownMarkingCodes,
			message: `${tally.unknownMarkingCodes} markings use a code this server does not read and were ignored`,
		},
	];
	warnings.filter(({ count }) => count > 0).forEach((warning) => onWarning?.(warning));

	return policy;
};
