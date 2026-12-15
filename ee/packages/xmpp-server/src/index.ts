export { XMPPServer } from './XMPPServer';
export type { XMPPServerOptions, SendChatMessageParams, SendPresenceParams, SubscriptionType } from './XMPPServer';
export { XMPP_SERVER_DEFAULTS } from './config';
export type { XMPPServerConfig, TlsConfig, MucDelegates, MucJoinDecision, UserCard } from './config';
export type { ConnectionStatus, IncomingChatMessage, IncomingPresence, MucRemoteOccupant, XMPPServerEventMap } from './events';
export type { MucRoomSettings, MucStanding, MucWhois } from './muc/standing';
export { escapeLocalpart, unescapeLocalpart } from './jid/escaping';
export { normalizeDomain } from './jid/normalize';
export { XmppError, InvalidJidError, DomainNotAllowedError, NotJoinedToRemoteRoomError, ServerNotRunningError } from './errors';
export { IqErrorResponse, IqTimeoutError } from './iq/IqTracker';
export type { IqRequestHandler, IqRequestType } from './iq/IqRegistry';
export type { Logger } from './logger';
export { resolveXmppServer } from './s2s/dnsResolver';
export type { XmppDnsResolver, XmppServerAddress } from './s2s/dnsResolver';

export { formTemplateNodeOf } from './service/helpers/formDefinition';
export { XMPPServerService } from './service/XMPPServerService';
export type { InboundHandlerObserver, XMPPServerServiceOptions } from './service/XMPPServerService';
