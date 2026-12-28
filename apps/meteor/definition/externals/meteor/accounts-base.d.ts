declare module 'meteor/accounts-base' {
	namespace Accounts {
		const storageLocation: Window['localStorage'];

		const expireTokenInterval: NodeJS.Timeout;
	}
}
