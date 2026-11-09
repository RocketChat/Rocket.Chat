// The Hono middlewares the routes use, required as CommonJS: Meteor's server bundle can't load `exports`-only subpaths from an ES module.
exports.bodyLimit = require('hono/body-limit').bodyLimit;
exports.cors = require('hono/cors').cors;
