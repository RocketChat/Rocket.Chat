import { DDPSDK } from '@rocket.chat/ddp-client';
import { createContext, useContext } from 'react';

import type { RoomItem } from '../types';

export type ChatSDK = DDPSDK;

export type ChatSession = { sdk: ChatSDK; serverUrl: string; uid: string; token: string };

export type RoomRef = Pick<RoomItem, 'rid' | 't' | 'name' | 'ls'>;

export const DEFAULT_SERVER = 'open.rocket.chat';

export const normalizeUrl = (input: string) => {
	const url = input.trim().replace(/\/+$/, '');
	return /^https?:\/\//.test(url) ? url : `https://${url}`;
};

export const connect = (serverUrl: string) => DDPSDK.createAndConnect(serverUrl);

export const userAvatarUrl = (serverUrl: string, username: string) => `${serverUrl}/avatar/${encodeURIComponent(username)}`;

export const roomAvatarUrl = (serverUrl: string, room: RoomRef) =>
	room.t === 'd' ? userAvatarUrl(serverUrl, room.name) : `${serverUrl}/avatar/room/${room.rid}`;

const SessionContext = createContext<ChatSession | null>(null);

export const SessionProvider = SessionContext.Provider;

export function useSDK(): ChatSession {
	const session = useContext(SessionContext);
	if (!session) throw new Error('useSDK must be used while logged in');
	return session;
}
