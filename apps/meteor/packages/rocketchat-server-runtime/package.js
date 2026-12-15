Package.describe({
	name: 'rocketchat:server-runtime',
	version: '0.0.1',
	summary: "Meteor's server runtime, kept out of the browser bundle",
	git: '',
});

// The web client talks to the server over DDPSDK and REST only, so the DDP client, accounts, minimongo and
// hot-code-push halves of these packages must not ship to the browser.
const serverPackages = [
	// Sets the Mongo connection options, so it has to load before any package creates a collection.
	'rocketchat:mongo-config',
	'meteor-base@1.5.2',
	'accounts-base@3.5.0',
	'accounts-password@3.3.5',
	'ddp-rate-limiter@1.3.1',
	'rate-limit@1.2.1',
	'ddp-common@1.4.6',
	'webapp@2.4.2',
	'mongo@2.6.3',
	'shell-server@0.7.2',
	'routepolicy@1.1.3',
	'facts-base@1.0.3',
	'autoupdate@2.0.2',
	'meteorhacks:inject-initial',
];

Package.onUse(function (api) {
	api.use(serverPackages, 'server');
	api.imply(serverPackages, 'server');
});
