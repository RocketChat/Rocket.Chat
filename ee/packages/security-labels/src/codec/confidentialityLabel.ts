import type { ISecurityLabel, SecurityCategory, SecurityCategoryTagType } from '@rocket.chat/core-typings';
import type { Document, Element } from '@xmldom/xmldom';

import { STANAG_4774_NAMESPACE } from './binder';
import { LabelCodecError } from '../errors';
import { categoryKey } from '../policy/types';
import type { SecurityCategoryDefinition, SecurityPolicy } from '../policy/types';

type CategoryType = 'RESTRICTIVE' | 'PERMISSIVE' | 'INFORMATIVE';

const categoryTypeOf: Record<SecurityCategoryTagType, CategoryType> = {
	restrictive: 'RESTRICTIVE',
	enumeratedRestrictive: 'RESTRICTIVE',
	permissive: 'PERMISSIVE',
	enumeratedPermissive: 'PERMISSIVE',
	informative: 'INFORMATIVE',
};

const isCategoryType = (value: string): value is CategoryType => ['RESTRICTIVE', 'PERMISSIVE', 'INFORMATIVE'].includes(value);

const oidUri = (oid: string): string => `urn:oid:${oid}`;

const malformed = (message: string): LabelCodecError => new LabelCodecError('malformed', message);

const elementChildren = (parent: Element): Element[] =>
	Array.from(parent.childNodes).filter((node): node is Element => node.nodeType === node.ELEMENT_NODE);

/**
 * Children in the ADatP-4774 namespace; elements of other namespaces are extensions and are skipped.
 */
const labelChildren = (parent: Element, allowed: string[]): Element[] =>
	elementChildren(parent).filter((child) => {
		if (child.namespaceURI !== STANAG_4774_NAMESPACE) return false;
		if (!allowed.includes(child.localName ?? '')) {
			throw malformed(`<${parent.localName}> may not contain <${child.localName}>`);
		}
		return true;
	});

const only = (children: Element[], name: string, parent: string): Element | undefined => {
	const matches = children.filter(({ localName }) => localName === name);
	if (matches.length > 1) {
		throw malformed(`<${parent}> has more than one <${name}>`);
	}
	return matches[0];
};

const textOf = (element: Element): string => (element.textContent ?? '').trim();

const dateOf = (element: Element | undefined): Date | undefined => {
	if (!element) return undefined;
	const date = new Date(textOf(element));
	if (Number.isNaN(date.getTime())) {
		throw malformed(`<${element.localName}> is not a date: ${textOf(element)}`);
	}
	return date;
};

/**
 * The label's review date, written as an attribute of the label in the public examples of the standard and as an
 * element in older ones; both are read, and a label giving both is refused.
 */
const reviewDateOf = (root: Element, element: Element | undefined): Date | undefined => {
	const attribute = root.getAttribute('ReviewDateTime')?.trim();
	if (!attribute) return dateOf(element);
	if (element) {
		throw malformed('The label gives its review date twice');
	}
	const date = new Date(attribute);
	if (Number.isNaN(date.getTime())) {
		throw malformed(`ReviewDateTime is not a date: ${attribute}`);
	}
	return date;
};

const appendText = (document: Document, parent: Element, name: string, text: string): Element => {
	const element = document.createElementNS(STANAG_4774_NAMESPACE, name);
	element.appendChild(document.createTextNode(text));
	parent.appendChild(element);
	return element;
};

/**
 * Writes a label of `policy` as an ADatP-4774 `ConfidentialityLabel`, naming the policy, classification and
 * categories as the SPIF names them, one `Category` per tag in SPIF order. Provisional until G3: the element layout
 * follows the public examples of the standard.
 */
export const confidentialityLabelElement = (document: Document, policy: SecurityPolicy, label: ISecurityLabel): Element => {
	if (label.policyId !== policy.id) {
		throw new LabelCodecError('unknown-policy', `The label is under ${label.policyId}, not the active policy ${policy.id}`);
	}
	const classification = policy.classificationsByLacv.get(label.classification);
	if (!classification) {
		throw new LabelCodecError('unknown-classification', `The policy has no classification ${label.classification}`);
	}
	const unknown = label.categories.find((category) => !policy.categoriesByKey.has(categoryKey(category)));
	if (unknown) {
		throw new LabelCodecError('unknown-category', `The policy has no category ${categoryKey(unknown)}`);
	}

	const root = document.createElementNS(STANAG_4774_NAMESPACE, 'ConfidentialityLabel');
	const information = document.createElementNS(STANAG_4774_NAMESPACE, 'ConfidentialityInformation');
	root.appendChild(information);
	appendText(document, information, 'PolicyIdentifier', policy.name).setAttribute('URI', oidUri(policy.id));
	appendText(document, information, 'Classification', classification.name);

	const present = new Set(label.categories.map(categoryKey));
	for (const tagSet of policy.tagSets) {
		for (const tag of tagSet.tags) {
			const values = tag.categories.filter((category) => present.has(categoryKey(category)));
			if (!values.length) continue;
			const category = document.createElementNS(STANAG_4774_NAMESPACE, 'Category');
			category.setAttribute('TagName', tag.name);
			category.setAttribute('Type', categoryTypeOf[tag.tagType]);
			category.setAttribute('URI', oidUri(tagSet.id));
			values.forEach(({ name }) => appendText(document, category, 'GenericValue', name));
			information.appendChild(category);
		}
	}

	if (label.creationDateTime) {
		appendText(document, root, 'CreationDateTime', label.creationDateTime.toISOString());
	}
	if (label.reviewDateTime) {
		root.setAttribute('ReviewDateTime', label.reviewDateTime.toISOString());
	}
	return root;
};

const policyMatches = (policy: SecurityPolicy, identifier: Element): boolean => {
	const uri = identifier.getAttribute('URI')?.trim();
	return uri ? uri === oidUri(policy.id) : textOf(identifier) === policy.name;
};

const categoriesOf = (policy: SecurityPolicy, element: Element): SecurityCategory[] => {
	const type = element.getAttribute('Type')?.trim() ?? '';
	const uri = element.getAttribute('URI')?.trim() ?? '';
	if (!isCategoryType(type)) {
		throw malformed(`<Category> has an unknown Type: ${type}`);
	}
	const tagSet = policy.tagSets.find(({ id }) => oidUri(id) === uri);
	if (!tagSet) {
		throw new LabelCodecError('unknown-category', `The policy has no tag set ${uri}`);
	}
	const candidates = tagSet.tags.filter(({ tagType }) => categoryTypeOf[tagType] === type).flatMap(({ categories }) => categories);
	const values = labelChildren(element, ['GenericValue']);
	if (!values.length) {
		throw malformed(`<Category TagName="${element.getAttribute('TagName') ?? ''}"> has no value`);
	}
	return values.map((value) => {
		const text = textOf(value);
		const match: SecurityCategoryDefinition | undefined =
			candidates.find(({ name }) => name === text) ?? candidates.find(({ lacv }) => lacv === text);
		if (!match) {
			throw new LabelCodecError('unknown-category', `Tag set ${uri} has no ${type.toLowerCase()} category ${text}`);
		}
		return { tagSetId: match.tagSetId, tagType: match.tagType, lacv: match.lacv };
	});
};

/**
 * Reads an ADatP-4774 label as a label of `policy`. Strict: a label under another policy, or naming a classification
 * or category the policy does not define, is refused rather than partly understood. Provisional until G3.
 */
export const labelFromConfidentialityLabel = (policy: SecurityPolicy, root: Element): ISecurityLabel => {
	const children = labelChildren(root, ['ConfidentialityInformation', 'CreationDateTime', 'ReviewDateTime']);
	const information = only(children, 'ConfidentialityInformation', root.localName ?? '');
	if (!information) {
		throw malformed('The label has no <ConfidentialityInformation>');
	}
	const parts = labelChildren(information, ['PolicyIdentifier', 'Classification', 'PrivacyMark', 'Category']);
	const identifier = only(parts, 'PolicyIdentifier', 'ConfidentialityInformation');
	if (!identifier) {
		throw malformed('The label has no <PolicyIdentifier>');
	}
	if (!policyMatches(policy, identifier)) {
		throw new LabelCodecError('unknown-policy', `The label is under ${identifier.getAttribute('URI') || textOf(identifier)}`);
	}
	const classificationElement = only(parts, 'Classification', 'ConfidentialityInformation');
	if (!classificationElement) {
		throw malformed('The label has no <Classification>');
	}
	const classification = policy.classifications.find(({ name }) => name === textOf(classificationElement));
	if (!classification) {
		throw new LabelCodecError('unknown-classification', `The policy has no classification ${textOf(classificationElement)}`);
	}

	const seen = new Set<string>();
	const categories = parts
		.filter(({ localName }) => localName === 'Category')
		.flatMap((element) => categoriesOf(policy, element))
		.filter((category) => {
			const key = categoryKey(category);
			if (seen.has(key)) return false;
			seen.add(key);
			return true;
		});

	const creationDateTime = dateOf(only(children, 'CreationDateTime', root.localName ?? ''));
	const reviewDateTime = reviewDateOf(root, only(children, 'ReviewDateTime', root.localName ?? ''));
	return {
		policyId: policy.id,
		classification: classification.lacv,
		categories,
		...(creationDateTime && { creationDateTime }),
		...(reviewDateTime && { reviewDateTime }),
	};
};
