import { apiUrl } from './api-data';

type MethodResult = { result?: unknown; error?: { error: string; reason?: string } };

export type DdpSession = {
	id: string;
	closed: Promise<void>;
	call: (method: string, ...params: unknown[]) => Promise<MethodResult>;
};

const sockets: WebSocket[] = [];

export const openDdpSession = (authToken: string) =>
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
		let id = '';
		socket.addEventListener('open', () => socket.send(JSON.stringify({ msg: 'connect', version: '1', support: ['1'] })));
		socket.addEventListener('error', () => reject(new Error('the DDP socket failed')));
		socket.addEventListener('message', ({ data }) => {
			const message = JSON.parse(String(data));
			if (message.msg === 'ping') {
				socket.send(JSON.stringify({ msg: 'pong' }));
			}
			if (message.msg === 'connected') {
				id = message.session;
				socket.send(JSON.stringify({ msg: 'method', id: 'login', method: 'login', params: [{ resume: authToken }] }));
			}
			if (message.msg === 'result' && message.id === 'login') {
				if (message.error) {
					reject(new Error(`login failed: ${message.error.reason}`));
					return;
				}
				resolve({ id, closed, call });
			}
		});
	});

export const closeDdpSessions = () => sockets.forEach((socket) => socket.close());
