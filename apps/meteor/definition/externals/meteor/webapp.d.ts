declare module 'meteor/webapp' {
	import type { Server } from 'node:http';
	import type { ListenOptions } from 'node:net';

	namespace WebApp {
		// Meteor documents it as overridable, to change how the server listens.
		let startListening: (httpServer: Server, listenOptions: ListenOptions, cb: () => void) => void;
	}
}
