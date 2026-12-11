export { XMPPServer } from './XMPPServer';
export type { ActivityReport, XMPPServerOptions, SendChatMessageParams, SendPresenceParams, SubscriptionType } from './XMPPServer';
export { XMPP_SERVER_DEFAULTS } from './config';
export type { XMPPServerConfig, TlsConfig, XMPPServerDelegates, MucJoinDecision } from './config';
export type { ConnectionStatus, IncomingChatMessage, IncomingPresence, MucRemoteOccupant, XMPPServerEventMap } from './events';
export { escapeLocalpart, unescapeLocalpart } from './jid/escaping';
export { normalizeDomain } from './jid/normalize';
export { XmppError, InvalidJidError, DomainNotAllowedError, NotJoinedToRemoteRoomError, ServerNotRunningError } from './errors';
export type { Logger } from './logger';
export { resolveXmppServer } from './s2s/dnsResolver';
export type { XmppDnsResolver, XmppServerAddress } from './s2s/dnsResolver';

export { XMPPServerService } from './service/XMPPServerService';
export type { InboundHandlerObserver, XMPPServerServiceOptions } from './service/XMPPServerService';
