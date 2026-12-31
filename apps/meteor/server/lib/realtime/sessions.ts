import { watchLoginToken } from '@rocket.chat/accounts';
import { ConnectionLifecycle, ConnectionLoginTokens, ConnectionRegistry } from '@rocket.chat/ddp-server';

export const lifecycle = new ConnectionLifecycle();

/** The websocket sessions this process serves. */
export const sessions = new ConnectionRegistry(lifecycle);

/** The login tokens of the connections this process serves, REST calls included. */
export const connectionTokens = new ConnectionLoginTokens(watchLoginToken);
