declare module 'meteor/webapp' {
	import type { Server } from 'node:http';
	import type { ListenOptions } from 'node:net';

	import type * as express from 'express';

	namespace WebApp {
		// Present in Meteor 3's generated types but missing from @types/meteor.
		const rawHandlers: express.Application;

		const expressApp: express.Application;

		// Meteor documents it as overridable, to change how the server listens.
		let startListening: (httpServer: Server, listenOptions: ListenOptions, cb: () => void) => void;
	}
}
