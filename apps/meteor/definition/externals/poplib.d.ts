declare module '@rocket.chat/poplib' {
	import type { EventEmitter } from 'node:events';
	export default class POP3Client extends EventEmitter<{
		'connect': [];
		'login': [boolean];
		'list': [boolean, number];
		'retr': [boolean, number, string | null];
		'dele': [boolean];
		'invalid-state': [string];
		'error': [Error];
		'locked': [string];
	}> {
		constructor(port: number, host: string, options: { enabletls: boolean; debug: typeof console.log });

		login(username: string, password: string): void;

		list(): void;

		retr(number: number): void;

		dele(number: number): void;

		quit(): void;
	}
}
