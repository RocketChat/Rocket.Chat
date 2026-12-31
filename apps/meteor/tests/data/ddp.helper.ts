import { apiUrl } from './api-data';

export type MethodResult = { result?: unknown; error?: { error: string | number; reason?: string } };

export type DdpSession = {
	id: string;
	closed: Promise<void>;
	call: (method: string, ...params: unknown[]) => Promise<MethodResult>;
};

const sockets: WebSocket[] = [];

export const openAnonymousDdpSession = () =>
	new Promise<DdpSession>((resolve, reject) => {
		const socket = new WebSocket(`${apiUrl.replace(/^http/, 'ws')}/websocket`);
		sockets.push(socket);
		const closed = new Promise<void>((resolveClosed) => socket.addEventListener('close', () => resolveClosed()));
		let nextId = 0;
		const call = (method: string, ...params: unknown[]) =>
			new Promise<MethodResult>((resolveCall) => {
				const id = String(++nextId);
				const onResult = ({ data }: MessageEvent) => {
					const message = JSON.parse(String(data));
					if (message.msg === 'result' && message.id === id) {
						socket.removeEventListener('message', onResult);
						resolveCall(message);
					}
				};
				socket.addEventListener('message', onResult);
				socket.send(JSON.stringify({ msg: 'method', id, method, params }));
			});
		socket.addEventListener('open', () => socket.send(JSON.stringify({ msg: 'connect', version: '1', support: ['1'] })));
		socket.addEventListener('error', () => reject(new Error('the DDP socket failed')));
		socket.addEventListener('message', ({ data }) => {
			const message = JSON.parse(String(data));
			if (message.msg === 'ping') {
				socket.send(JSON.stringify({ msg: 'pong' }));
			}
			if (message.msg === 'connected') {
				resolve({ id: message.session, closed, call });
			}
		});
	});

export const openDdpSession = async (authToken: string) => {
	const session = await openAnonymousDdpSession();
	const { error } = await session.call('login', { resume: authToken });
	if (error) {
		throw new Error(`login failed: ${error.reason}`);
	}
	return session;
};

export const closesWithin = (session: DdpSession, ms: number) =>
	Promise.race([session.closed.then(() => true), new Promise<boolean>((resolve) => setTimeout(() => resolve(false), ms))]);

export const closeDdpSessions = () => sockets.forEach((socket) => socket.close());
