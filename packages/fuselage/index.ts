if (process.env.NODE_ENV === 'production') {
	// oxlint-disable-next-line typescript/no-require-imports -- The CommonJS entry must load only the selected bundle.
	module.exports = require('./dist/fuselage.production.js');
} else {
	// oxlint-disable-next-line typescript/no-require-imports -- The CommonJS entry must load only the selected bundle.
	module.exports = require('./dist/fuselage.development.js');
}
