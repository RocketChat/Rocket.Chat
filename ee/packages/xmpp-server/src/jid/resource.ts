/** The resource local users act under on the XMPP network (fmn-spiral-6 full-jid R1). */
export const LOCAL_USER_RESOURCE = 'rocketchat';

/**
 * The full JID a local user's stanza is sent from: a bare address at `domain` gets the local resource, and any other
 * address, full or remote, is kept as it is.
 */
export function asLocalFullJid(jid: string, domain: string): string {
	if (jid.includes('/')) {
		return jid;
	}
	const at = jid.lastIndexOf('@');
	return at > 0 && jid.slice(at + 1) === domain ? `${jid}/${LOCAL_USER_RESOURCE}` : jid;
}
