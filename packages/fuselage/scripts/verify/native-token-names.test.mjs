import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { checkNativeModules, dollarNames } from './native-token-names.mjs';

test('a token or theme key with `$` is found in a frame and in a prop', () => {
	assert.deepEqual(dollarNames("const Frame = styled(View, { width: '$x20', color: '$rcx-font-default' });"), [
		'$x20',
		'$rcx-font-default',
	]);
	assert.deepEqual(dollarNames('const Part = () => <Frame backgroundColor="$rcx-surface-tint" />;'), ['$rcx-surface-tint']);
});

test('the other Tamagui 2 forms are found: a category, a negative step, a name inside a longer value and a media key', () => {
	assert.deepEqual(dollarNames("const style = { padding: '$space.x8', margin: '$-x4' };"), ['$space.x8', '$-x4']);
	assert.deepEqual(dollarNames('const style = { boxShadow: `0 0 ${blur}px $rcx-shadow-highlight` };'), ['$rcx-shadow-highlight']);
	assert.deepEqual(dollarNames('const style = { $md: { padding: 8 } };'), ['$md']);
});

test('a name that repeats is reported once', () => {
	assert.deepEqual(dollarNames("const style = { width: '$x20', height: '$x20' };"), ['$x20']);
});

test('a bare name, a template placeholder, a replacement group, an amount and a comment do not count', () => {
	assert.deepEqual(dollarNames("const Frame = styled(View, { width: 'x20', color: 'rcx-font-default' });"), []);
	assert.deepEqual(dollarNames("const label = `${name}: $2.00`.replace(/(a)$/, '$1');"), []);
	assert.deepEqual(dollarNames("// was '$x20'\n/* and '$x24' */\nconst width = 'x20';"), []);
});

test('a comment marker inside a string does not hide the names after it', () => {
	assert.deepEqual(dollarNames('const Part = () => <Frame accessibilityLabel="//" width="$x20" />;'), ['$x20']);
	assert.deepEqual(dollarNames("const style = { content: '/*', width: '$x20', height: `/*${'$x24'}` };"), ['$x20', '$x24']);
	assert.deepEqual(dollarNames("const url = 'https://rocket.chat'; // was '$x20'"), []);
});

test('checkNativeModules reports native modules only', () => {
	const directory = mkdtempSync(join(tmpdir(), 'native-token-names-'));
	try {
		writeFileSync(join(directory, 'Bad.native.tsx'), "export const width = '$x20';\n");
		writeFileSync(
			join(directory, 'helper.native.ts'),
			"export const style = { color: '$rcx-font-default', borderRadius: '$radius.small' };\n",
		);
		writeFileSync(join(directory, 'Good.native.tsx'), "export const width = 'x20';\n");
		writeFileSync(join(directory, 'Web.tsx'), "export const width = '$x20';\n");
		assert.deepEqual(checkNativeModules(directory), [
			`${join(directory, 'Bad.native.tsx')}: names $x20, write x20`,
			`${join(directory, 'helper.native.ts')}: names $rcx-font-default, write rcx-font-default`,
			`${join(directory, 'helper.native.ts')}: names $radius.small, write small`,
		]);
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
});

test('the package passes: no native module names a token with `$`', () => {
	assert.deepEqual(checkNativeModules(join(import.meta.dirname, '../../src')), []);
});
