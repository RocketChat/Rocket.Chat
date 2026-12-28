Package.describe({
	name: 'rocketchat:server-runtime',
	version: '0.0.1',
	summary: "Meteor's server runtime, kept out of the browser bundle",
	git: '',
});

// The web client talks to the server over DDPSDK and REST only, so the DDP client and minimongo halves of
// these packages must not ship to the browser.
const serverPackages = [
	// Opens the Mongo connection with its options, so it has to load before anything uses a model.
	'rocketchat:mongo-config',
	'ddp@1.4.3',
	'ddp-common@1.4.6',
	'webapp@2.4.2',
	'mongo@2.6.3',
	'shell-server@0.7.2',
	'routepolicy@1.1.3',
];

Package.onUse(function (api) {
	api.use(serverPackages, 'server');
	api.imply(serverPackages, 'server');
});
