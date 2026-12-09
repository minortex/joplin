const baseConfig = require('../../jest.config.base.js');
const path = require('path');

// React Native 0.86 split the Jest preset into the @react-native/jest-preset
// package. The POC pins React Native 0.83 (Expo SDK 55), whose preset is a
// single file that Jest can't consume as a `preset`. Inline the pieces this
// config doesn't override (the transform/testEnvironment/transformIgnorePatterns
// below replace the rest of the preset).
const rnRoot = path.dirname(require.resolve('react-native/package.json'));

module.exports = {
	...baseConfig,

	haste: {
		defaultPlatform: 'ios',
		platforms: ['android', 'ios', 'native'],
	},
	resolver: path.join(rnRoot, 'jest/resolver.js'),
	setupFiles: [path.join(rnRoot, 'jest/setup.js')],

	'moduleFileExtensions': [
		'ts',
		'tsx',
		'js',
		'jsx',
	],

	'transform': {
		// React Native (and other deps) ship untranspiled ESM/Flow .js; the
		// preset normally supplies this babel-jest rule. See the note above.
		'^.+\\.(js|jsx)$': 'babel-jest',
		'\\.(ts|tsx)$': 'ts-jest',
	},

	testEnvironment: 'node',
	testMatch: ['**/*.test.(ts|tsx)'],

	testPathIgnorePatterns: ['<rootDir>/node_modules/'],
	setupFilesAfterEnv: ['./jest.setup.js'],

	// Do transform most packages in node_modules (transformations correct unrecognized
	// import syntax)
	transformIgnorePatterns: ['<rootDir>/node_modules/jest', '<rootDir>/node_modules/js-draw', 'node_modules/jsdom', 'node_modules/whatwg-url'],

	slowTestThreshold: 40,
};
