export const XEP_0258_NAMESPACE = 'urn:xmpp:sec-label:0';

/** A label is a few hundred bytes; anything far larger is refused before it is parsed */
export const DEFAULT_MAX_LABEL_BYTES = 64 * 1024;
