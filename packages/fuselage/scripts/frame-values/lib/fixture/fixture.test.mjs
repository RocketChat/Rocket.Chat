// The generator end to end: its output for the fixture, a frame made of the primitives, compiled by the zero-runtime build the apps use, leaves no
// token for the unresolved-token gate to find.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { tamaguiPlugin } from '@tamagui/vite-plugin';
import { build } from 'vite';

import { resolvePrimitives } from '../../../resolve-primitives.mjs';
import { unresolvedTokens } from '../../../verify/zero-stylesheet.mjs';
import { generateFrameValues, loadModules } from '../generate.mts';
import { size } from '../tokens.mts';

const fuselageRoot = join(import.meta.dirname, '../../../..');
const frame = join(import.meta.dirname, 'Probe.tsx');

// Throws on a frame the compiler cannot lower: a zero build keeps no frame on the runtime.
const zeroStylesheet = async () => {
	const outDir = mkdtempSync(join(tmpdir(), 'frame-values-'));
	try {
		await build({
			root: fuselageRoot,
			configFile: false,
			logLevel: 'error',
			plugins: [
				resolvePrimitives(),
				tamaguiPlugin({
					config: join(fuselageRoot, 'src/tamagui.config.ts'),
					components: [join(fuselageRoot, 'src/primitives/bases.ts')],
					outputCSS: './.tamagui/zero/tamagui-zero.css',
					experimental: { zeroRuntime: true },
				}),
			],
			build: { outDir, emptyOutDir: false, rollupOptions: { input: join(import.meta.dirname, 'index.html'), external: [/^react/] } },
		});
		return readFileSync(join(outDir, 'tamagui-zero.css'), 'utf8');
	} finally {
		rmSync(outDir, { recursive: true, force: true });
	}
};

test('the fixture section is what its module generates', async () => {
	const { problems, targets } = await loadModules(import.meta.dirname);

	assert.deepEqual([...problems, ...(await generateFrameValues(targets, true))], []);
});

const splitPrimitives = (code) => resolvePrimitives().transform.handler(code, frame)?.code;

test("the zero build takes Tamagui's primitives from Tamagui, and the others from their own module", () => {
	assert.equal(
		splitPrimitives("import { Pressable, styled, type Frame, View as Box } from '../../../../src/primitives';"),
		"import { styled, type Frame, View as Box } from '@tamagui/core'; import { Pressable } from '../../../../src/primitives/Pressable';",
	);
	assert.equal(
		splitPrimitives("import { Pressable as Press } from '../../../../src/primitives/index';"),
		"import { Pressable as Press } from '../../../../src/primitives/Pressable';",
	);
	assert.equal(splitPrimitives("import { View } from '../../../../src/primitives/View';"), "import { View } from '@tamagui/core';");
	assert.equal(
		splitPrimitives("import { Image, View } from '../../../../src/primitives';"),
		"import { View } from '@tamagui/core'; import { Image } from '../../../../src/primitives/Image';",
	);
	assert.equal(splitPrimitives("import { Image } from '../../../../src/primitives/Image';"), undefined);
	assert.equal(splitPrimitives("import type { Frame } from '../../../../src/primitives';"), undefined);
	assert.equal(splitPrimitives("import { View } from '../primitives';"), undefined);
});

test("a primitive of Fuselage's own can be a frame made of Tamagui's", () => {
	const scrollArea = join(import.meta.dirname, '../../../../src/primitives/ScrollArea/ScrollArea.tsx');
	assert.equal(
		resolvePrimitives().transform.handler("import { styled } from '../styled';", scrollArea)?.code,
		"import { styled } from '@tamagui/core';",
	);
});

const withIcon = "import { Icon, styled } from '../../../../src/primitives'; ";
const icon = (code) => splitPrimitives(withIcon + code)?.split("from '../../../../src/primitives/Icon'; ")[1];

test('the zero build draws the icon a name stands for, whether it is known at build time or not', () => {
	assert.equal(
		icon("<Icon name='chat' size='x16' />"),
		'<Icon className={fuselageIconClassName("chat")} render={<i aria-hidden=\'true\' />} size=\'x16\' >{fuselageIconCharacter("chat")}</Icon>',
	);
	assert.equal(
		icon('const Mark = styled(Icon, {}); const Round = styled(Mark, {}); <Round className={mine} name={on ? a : b} />'),
		"const Mark = styled(Icon, {}); const Round = styled(Mark, {}); <Round  className={fuselageIconClassName(on ? a : b, mine)} render={<i aria-hidden='true' />} >{fuselageIconCharacter(on ? a : b)}</Round>",
	);
	assert.equal(
		splitPrimitives(
			"import { View } from '../../../../src/primitives'; import { Icon } from '../../../../src/components/Icon'; <Icon name='chat' />",
		),
		"import { View } from '@tamagui/core'; import { Icon } from '../../../../src/components/Icon'; <Icon name='chat' />",
	);
});

test('the zero build gives the element of an icon what its caller gives the icon, in the same order', () => {
	const element = (attributes, before = '') =>
		icon(`${before}<Icon name='chat' ${attributes} />`)
			?.match(/render=\{<i aria-hidden='true'\s?(.*?)\s?\/>\}(.*?) >/)
			.slice(1);
	const helper = "import { pickWebPressHandlers } from '../../../../src/helpers/pickWebPressHandlers'; ";

	const placed = "ref={ref} id='a' title={t} role='img' aria-label='b' data-qa='c' onClick={f} onKeyDown={f} onMouseEnter={f} onFocus={f}";
	assert.equal(element(`${placed} padding='x4'`)[0], placed);
	assert.match(element(`${placed} padding='x4'`)[1], /^\s+padding='x4'$/);
	assert.equal(element("testID='a' data-testid='b'")[0], "data-testid='a' data-testid='b'");
	assert.equal(element("{...pickWebPressHandlers(props)} role='img'", helper)[0], "{...pickWebPressHandlers(props)} role='img'");

	// What it can't place stays where the compiler rejects it
	for (const attribute of ['{...props}', '{...pickWebPressHandlers(props)}', 'onPress={f}', 'onLongPress={f}']) {
		assert.deepEqual(element(attribute), ['', ` ${attribute}`], attribute);
	}
});

test('the zero build rejects an icon it would leave without a glyph', () => {
	for (const code of [
		'export const Mark = styled(Icon, {});',
		'const Mark = styled(Icon, {}); export { Mark };',
		'render(Icon);',
		'const Mark = Icon as any;',
		'const Mark = Icon!;',
	]) {
		assert.throws(() => icon(code), /it is a frame of an icon/);
	}
	for (const code of [
		"<Icon size='x16' />",
		'<Icon {...props} />',
		"<Icon name='chat'>chat</Icon>",
		"<Icon name='chat' render={<i />} />",
	]) {
		assert.throws(() => icon(code), /takes the `name` of an icon, and neither children nor `render`/);
	}
});

test('the zero build rejects an import of the primitives it cannot split', () => {
	assert.throws(() => splitPrimitives("import * as primitives from '../../../../src/primitives';"), /import the primitives by name/);
});

test('a $ reference is a problem, and the section is not written', async () => {
	const before = readFileSync(frame, 'utf8');
	const generate = () => `const probeFrame = { color: '$rcx-font-default', padding: '$space.x5', zIndex: '$zIndex.drag' } as const;`;

	const [problem] = await generateFrameValues([{ file: frame, generate }], false);

	assert.match(problem, /no token, theme key or condition for \$rcx-font-default, \$space\.x5, \$zIndex\.drag$/);
	assert.equal(readFileSync(frame, 'utf8'), before);
});

test('a condition the config lacks is a problem, and the section is not written', async () => {
	const before = readFileSync(frame, 'utf8');
	const generate = () => `const probeFrame = { padding: { default: 2, pointerCoars: 4, '@wide/probe-group': 8 } } as const;`;

	const [problem] = await generateFrameValues([{ file: frame, generate }], false);

	assert.match(problem, /no token, theme key or condition for pointerCoars, @wide\/probe-group$/);
	assert.equal(readFileSync(frame, 'utf8'), before);
});

test('a token in a font property is a problem, and the section is not written', async () => {
	const before = readFileSync(frame, 'utf8');
	const generate = () => `const probeText = { fontSize: '${size('x24')}', lineHeight: '1.25rem' } as const;`;

	for (const check of [true, false]) {
		const [problem, ...rest] = await generateFrameValues([{ file: frame, generate }], check);

		assert.match(problem, /Probe\.tsx:\d+: `fontSize: x24` is written out as invalid CSS.*fontScale\(\)/);
		assert.deepEqual(rest, []);
		assert.equal(readFileSync(frame, 'utf8'), before);
	}
});

test('the zero build resolves every reference of the fixture', async () => {
	const css = await zeroStylesheet();

	assert.deepEqual(unresolvedTokens(css), []);
	for (const declaration of [
		'{color:var(--rcx-font-default)}',
		':where(:hover){background-color:var(--rcx-surface-hover)}',
		'{border-radius:var(--t-radius-medium)}',
		'{padding-inline:var(--t-space-x8)}',
		'{padding-block:2px}',
		/@media \(pointer: coarse\) ?\{[^{}]+\{padding-block:var\(--t-space-x4\)\}/,
		/@container probe-group \(max-width: 20rem\) ?\{[^{}]+\{padding-inline:var\(--t-space-x4\)\}/,
		/@media \(hover: none\) ?\{[^{}]+\{opacity:1\}/,
		/@media \(prefers-reduced-motion: reduce\) ?\{[^{}]+\{opacity:0\.75\}/,
		/:where\(\.t_group_probe:hover \*\)\{opacity:1\}/,
		'{border-width:1px}',
		'{min-height:28px}',
		'{width:20px}',
		':where(:hover){width:24px}',
		'{top:-1px}',
		'{max-width:1.25rem}',
		'--t-radius-medium:0.25rem',
		'--t-space-x8:8px',
		'{height:var(--t-size-x20)}',
		'--t-size-x20:1.25rem',
		'{font-size:0.875rem}',
		'{line-height:1.25rem}',
		'{font-weight:400}',
		':where(:focus-visible){z-index:var(--t-zIndex-raised)}',
		'--t-zIndex-dropIndicator:10000',
		'{transform:rotate(90deg)}',
		'{object-fit:cover}',
		/\{aspect-ratio:2\}/,
		/::placeholder ?\{color:var\(--rcx-font-hint\)/,
		'{text-align:center}',
		'{font-family:RocketChat}',
		'{font-size:1.5rem}',
		'{margin-inline-end:7px}',
	]) {
		const found = typeof declaration === 'string' ? css.includes(declaration) : declaration.test(css);
		assert.ok(found, `the stylesheet has no ${declaration}`);
	}

	// What a frame made from another adds to it
	for (const declaration of [
		'{font-weight:700}',
		'{opacity:0.25}',
		'{transform:rotate(180deg)}',
		'{z-index:var(--t-zIndex-overlay)}',
		'{border-radius:var(--t-radius-full)}',
		'{padding-inline:var(--t-space-x16)}',
		'{min-height:16px}',
		'{gap:var(--t-space-x12)}',
	]) {
		assert.ok(css.includes(declaration), `the stylesheet has no ${declaration}`);
	}
	assert.ok(!css.includes('{min-height:12px}'), 'the stylesheet has what a frame made from another replaces');
});
