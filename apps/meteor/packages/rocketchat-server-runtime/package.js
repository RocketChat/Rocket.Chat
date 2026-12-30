Package.describe({
	name: 'rocketchat:server-runtime',
	version: '0.0.1',
	summary: "Meteor's server runtime, kept out of the browser bundle",
	git: '',
});

const serverPackages = [
	'webapp@2.4.2',
	// Starts the development database; the server itself uses the driver of @rocket.chat/models.
	'mongo-dev-server@1.1.1',
	'shell-server@0.7.2',
];

Package.onUse(function (api) {
	api.use(serverPackages, 'server');
	api.imply(serverPackages, 'server');
});
