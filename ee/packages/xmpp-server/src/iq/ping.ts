import type Element from 'ltx/lib/Element';

import { xml } from '../xml/build';

/** XEP-0199: an empty result acknowledges the ping. */
export function buildPingReply(iq: Element): Element {
	return xml('iq', { from: iq.attrs.to, to: iq.attrs.from, id: iq.attrs.id, type: 'result' });
}
