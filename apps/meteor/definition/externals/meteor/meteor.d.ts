import 'meteor/meteor';

declare module 'meteor/meteor' {
	namespace Meteor {
		const server: {
			onConnectionHook: { each(iterator: (callback: (connection: unknown) => void) => boolean): void };
		};
	}
}
