import type Element from 'ltx/lib/Element';

import type { LabelCatalog } from '../config';
import { xml } from '../xml/build';
import { NS_SEC_LABEL_CATALOG } from '../xml/namespaces';
import { securityLabelChild } from '../xml/securityLabel';

/** Whether `iq` asks for an XEP-0258 label catalog. */
export function isCatalogRequest(iq: Element): boolean {
	return iq.name === 'iq' && iq.attrs.type === 'get' && !!iq.getChild('catalog', NS_SEC_LABEL_CATALOG);
}

/** The XEP-0258 catalog result for `iq`, naming the entity the catalog is for. */
export function buildCatalogReply(iq: Element, catalog: LabelCatalog): Element {
	const to = iq.getChild('catalog', NS_SEC_LABEL_CATALOG)?.attrs.to ?? iq.attrs.to;
	const element = xml('catalog', {
		xmlns: NS_SEC_LABEL_CATALOG,
		to,
		name: catalog.name,
		desc: catalog.desc,
		restrict: String(catalog.restrict),
	});
	for (const item of catalog.items) {
		element.cnode(
			xml('item', { selector: item.selector, ...(item.default && { default: 'true' }) }, securityLabelChild(item.securityLabel)),
		);
	}
	return xml('iq', { from: iq.attrs.to, to: iq.attrs.from, id: iq.attrs.id, type: 'result' }, element);
}
