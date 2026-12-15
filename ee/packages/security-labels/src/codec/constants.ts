export const XEP_0258_NAMESPACE = 'urn:xmpp:sec-label:0';
export const STANAG_4778_XMPP_NAMESPACE = 'urn:nato:stanag:4778:profile:xmpp:1:0';
export const STANAG_4778_BINDING_NAMESPACE = 'urn:nato:stanag:4778:bindinginformation:1:0';

/** A label is a few hundred bytes; anything far larger is refused before it is parsed */
export const DEFAULT_MAX_LABEL_BYTES = 64 * 1024;
