import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { tamaguiPlugin } from '@tamagui/vite-plugin';
import react from '@vitejs/plugin-react';
import autoprefixer from 'autoprefixer';
import postcss from 'postcss';
import postcssCustomProperties from 'postcss-custom-properties';
import postcssEasyImport from 'postcss-easy-import';
import postcssMediaMinmax from 'postcss-media-minmax';
import postcssNested from 'postcss-nested';
import type { Plugin, ResolvedConfig } from 'vite';
import { defineConfig } from 'vite';

import { clientPageAt, clientPages } from '../lib/clientPages';
import { reactCompilerPlugin } from './reactCompiler';
import { staticBox } from './staticBox/plugin';
import { distOnlyWorkspacePackages } from './workspacePackages.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const appRoot = resolve(here, '..');
const monorepoRoot = resolve(appRoot, '../..');
const require = createRequire(import.meta.url);
const swiperRoot = dirname(require.resolve('swiper/package.json'));

const rocketchatInfo = (): Plugin => {
	const virtualId = '\0rocketchat-info';

	const git = (command: string) => {
		try {
			return execSync(`git ${command}`, { cwd: appRoot, encoding: 'utf8' }).trim();
		} catch {
			return undefined;
		}
	};

	return {
		name: 'rocketchat-info',
		enforce: 'pre',
		resolveId: (id) => (id.endsWith('rocketchat.info') ? virtualId : undefined),
		load: (id) => {
			if (id !== virtualId) return undefined;

			const info = {
				...JSON.parse(readFileSync(join(appRoot, 'rocketchat.info'), 'utf8')),
				marketplaceApiVersion: (require('@rocket.chat/apps-engine/package.json') as { version: string }).version.replace(/^[^0-9]/g, ''),
				build: { date: new Date().toISOString() },
				commit: { hash: git('rev-parse HEAD'), branch: process.env.GITHUB_HEAD_REF || git('rev-parse --abbrev-ref HEAD') },
			};

			return `export const Info = ${JSON.stringify(info)};`;
		},
	};
};

// The Rocket.Chat server serves the client itself (`RC_CLIENT_TARGET=server`), or another host serves it in front of
// a proxy to the server (the default, used by the dev server and ui-preview).
const servedByServer = process.env.RC_CLIENT_TARGET === 'server';

type Instrumenter = {
	instrumentSync(code: string, filename: string, inputSourceMap?: unknown): string;
	lastSourceMap(): unknown;
};

// Coverage builds (`BABEL_ENV=coverage`, as CI sets it) count which app code the e2e tests run, which they read from
// `window.__coverage__`. Files are named by their absolute path, the form the coverage reports expect.
const coverage = (): Plugin => {
	const { createInstrumenter } = require('istanbul-lib-instrument') as {
		createInstrumenter: (options: Record<string, unknown>) => Instrumenter;
	};
	const instrumenter = createInstrumenter({ esModules: true, compact: false, produceSourceMap: true });

	return {
		name: 'rocketchat-coverage',
		apply: 'build',
		enforce: 'post',
		transform(code, id) {
			const file = id.split('?')[0];
			if (!file.startsWith(appRoot) || file.includes('/node_modules/') || !/\.[cm]?[jt]sx?$/.test(file)) {
				return null;
			}

			return { code: instrumenter.instrumentSync(code, file, this.getCombinedSourcemap()), map: instrumenter.lastSourceMap() as never };
		},
	};
};

// A production install has the peer and dev dependencies of workspace packages only in the app, so an import a
// package compiled from source cannot resolve from its own folder is resolved from the app.
const appFallbackResolve = (): Plugin => ({
	name: 'rocketchat-app-fallback-resolve',
	enforce: 'pre',
	async resolveId(source, importer, options) {
		if (!importer || source.startsWith('.') || source.startsWith('/') || source.startsWith('\0')) return null;

		const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
		return resolved ?? this.resolve(source, join(appRoot, 'package.json'), { ...options, skipSelf: true });
	},
});

// A package reached through both `import` and `require` (Fuselage ships CommonJS only) would otherwise be bundled
// twice, once per format, and the two copies don't share React contexts (react-aria's overlays, for one). Resolving
// `require` like `import` loads each package once.
const singlePackageFormat = (): Plugin => ({
	name: 'rocketchat-single-package-format',
	apply: 'build',
	enforce: 'pre',
	async resolveId(source, importer, options) {
		const { kind } = options as { kind?: string };
		if (kind !== 'require-call' || !importer || source.startsWith('.') || source.startsWith('/') || source.startsWith('\0')) {
			return null;
		}

		return this.resolve(source, importer, { ...options, kind: 'import-statement', skipSelf: true });
	},
});

// Swaps the modules whose behaviour behind a proxy differs for their implementations in vite/native.
const nativeModules = (): Plugin => {
	const replacements = new Map(
		Object.entries({
			'client/lib/getURL.ts': 'getURL.ts',
			'client/views/root/hooks/loggedIn/useRootUrlChange.tsx': 'useRootUrlChange.ts',
		}).map(([original, native]) => [join(appRoot, original), join(here, 'native', native)]),
	);

	return {
		name: 'rocketchat-native-modules',
		enforce: 'pre',
		async resolveId(source, importer, options) {
			if (!importer || !(source.startsWith('.') || source.startsWith('/'))) return null;

			const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
			return (resolved && replacements.get(resolved.id.split('?')[0])) ?? null;
		},
	};
};

// Keeps the last copy of each identical top-level rule or `@media` block, which the zero stylesheet repeats once per
// frame that uses them: the last copy is the one that wins the cascade, so the stylesheet resolves the same without
// the others.
const dedupeTopLevelRules = (css: string) => {
	const root = postcss.parse(css);
	const seen = new Set<string>();
	for (const node of [...(root.nodes ?? [])].reverse()) {
		const key = node.toString();
		if (seen.has(key)) {
			node.remove();
		} else {
			seen.add(key);
		}
	}
	return root.toString();
};

// Vite serves component stylesheets as `<style>` tags appended to `<head>` in dev, after the zero stylesheet's link;
// the built page lists the zero stylesheet last. Moving the link to the end of `<body>` gives dev the same order.
const zeroStylesheetLastInDev = (): Plugin => ({
	name: 'rocketchat-zero-stylesheet-last-in-dev',
	apply: 'serve',
	// Runs after Tamagui's own `post` plugin, which injects the link.
	enforce: 'post',
	transformIndexHtml: {
		order: 'post',
		handler(html) {
			const link = html.match(/<link\b[^>]*href="[^"]*tamagui-zero\.css"[^>]*>/);
			if (!link || !html.includes('</body>')) {
				return html;
			}
			return html.replace(link[0], '').replace('</body>', `${link[0]}\n</body>`);
		},
	},
});

// Why a zero stylesheet cannot ship: a token the Tamagui config lacks, or a theme key no theme class declares. The check
// lives with Fuselage's verify scripts, reached by path as the Tamagui config is.
const zeroStylesheetErrors = async (css: string): Promise<string[]> => {
	const verify: { zeroStylesheetErrors: (css: string) => Promise<string[]> } = await import(
		pathToFileURL(join(fuselageRoot, 'scripts/verify/zero-stylesheet.mjs')).href
	);
	return verify.zeroStylesheetErrors(css);
};

// Moves Tamagui's zero-runtime stylesheet into the bundle under a content hash, linked from every page and listed
// with each entry's stylesheets in the manifest, so the pages and the bundle load without anything else.
const zeroStylesheetInBundle = (): Plugin => {
	let config: ResolvedConfig;

	return {
		name: 'rocketchat-zero-stylesheet-in-bundle',
		apply: 'build',
		configResolved(resolved) {
			config = resolved;
		},
		// Tamagui writes the stylesheet when the bundle closes.
		closeBundle: {
			order: 'post',
			sequential: true,
			async handler() {
				const { assetsDir } = config.build;
				const outDir = resolve(config.root, config.build.outDir);
				const written = join(outDir, 'tamagui-zero.css');
				if (!existsSync(written)) {
					throw new Error(`Tamagui's zero-runtime stylesheet is missing from ${outDir}`);
				}

				const css = dedupeTopLevelRules(readFileSync(written, 'utf8'));
				const errors = await zeroStylesheetErrors(css);
				if (errors.length) {
					throw new Error(`Tamagui's zero-runtime stylesheet cannot ship. ${errors.join('. ')}`);
				}
				const file = `${assetsDir}/tamagui-zero-${createHash('sha256').update(css).digest('hex').slice(0, 8)}.css`;
				writeFileSync(join(outDir, file), css);
				rmSync(written);

				const href = `href="${config.base}tamagui-zero.css"`;
				for (const page of clientPages) {
					const pageFile = join(outDir, page);
					const html = readFileSync(pageFile, 'utf8');
					if (!html.includes(href)) {
						throw new Error(`${page} does not link Tamagui's zero-runtime stylesheet as ${href}`);
					}
					writeFileSync(pageFile, html.replace(href, `href="${config.base}${file}"`));
				}

				const manifestFile = join(outDir, '.vite/manifest.json');
				const manifest = JSON.parse(readFileSync(manifestFile, 'utf8')) as Record<string, { isEntry?: boolean; css?: string[] }>;
				for (const chunk of Object.values(manifest)) {
					if (chunk.isEntry) chunk.css = [...(chunk.css ?? []), file];
				}
				writeFileSync(manifestFile, JSON.stringify(manifest, null, 2));
			},
		},
	};
};

const fuselageRoot = resolve(appRoot, '../../packages/fuselage');

// Routes the running Rocket.Chat server answers; everything else is served by Vite.
const serverUrl = process.env.RC_SERVER_URL || 'http://localhost:3100';

// In dev the page is the one the local server renders, as in production, with Vite's entry in place of the built one.
// A remote server renders its own built client, so against one (or while the local server is still starting) the page
// is the client's own HTML file with the runtime config the server would otherwise inject.
const devPage = (): Plugin => ({
	name: 'rocketchat-dev-page',
	apply: 'serve',
	configureServer: ({ middlewares }) => {
		middlewares.use((req, _res, next) => {
			const page = clientPageAt((req.url ?? '/').split(/[?#]/, 1)[0]);
			if (page !== 'index.html') req.url = `/${page}`;
			next();
		});
	},
	transformIndexHtml: {
		order: 'pre',
		handler: async (html, { originalUrl, path }) => {
			const entry = path === '/conference.html' ? '/conference.ts' : '/entry.ts';
			if (process.env.RC_DEV_SERVER_PAGE === '1') {
				try {
					const response = await fetch(new URL(originalUrl ?? '/', serverUrl), { headers: { accept: 'text/html' } });
					if (response.ok) {
						return (await response.text()).replace('</head>', `<script type="module" src="${entry}"></script>\n</head>`);
					}
				} catch {
					// The local server is not up yet.
				}
			}

			return html.replace(
				'<head>',
				`<head>\n<script>window.__meteor_runtime_config__ = { ROOT_URL: window.location.origin + '/', ROOT_URL_PATH_PREFIX: '' };</script>`,
			);
		},
	},
});
const serverRoutes = [
	'/api',
	'^/oauth/(?!authorize|error/)',
	'/_oauth',
	'/_saml',
	'/_cas',
	'/_accounts',
	'/_timesync',
	'/i18n',
	'/avatar',
	'/emoji-custom',
	'/custom-sounds',
	'/file-upload',
	'/file-decrypt',
	'/ufs',
	'/data-export',
	'/assets',
	'/livechat',
	'/theme.css',
	'/video-conference/background-effects',
	'/robots.txt',
	'^/css-theme',
	'^/scripts_',
	// Federation: other homeservers reach the server through the dev origin.
	'/_matrix',
	'/.well-known/matrix',
];

// Cookies the server sets (rc_token for avatars and downloads) are scoped to its own domain; rewrite them to the dev origin.
const proxyTo = (options: { ws?: boolean } = {}) => ({
	target: serverUrl,
	changeOrigin: true,
	secure: true,
	cookieDomainRewrite: '',
	...options,
});

// Lazy modules a page loads as it starts, whatever the route: the routes the client imports on startup and the layout
// the root renders. They ship together, and each keeps its own initialization. What both pages start with is a group of
// its own, so the conference window doesn't download the main app's screens.
const toModuleSet = (files: string[]) => new Set(files.map((file) => join(appRoot, file)));

const mainBootModules = toModuleSet([
	'client/startup/index.ts',
	'client/views/omnichannel/index.ts',
	'client/views/admin/index.ts',
	'client/views/marketplace/index.ts',
	'client/views/account/index.ts',
	'client/views/root/MainLayout/MainLayout.tsx',
]);

const sharedBootModules = toModuleSet([
	'client/meteor/login/index.ts',
	'client/lib/rooms/roomTypes/index.ts',
	'client/startup/embeddedCallProviders.tsx',
	'client/startup/appRoot.tsx',
	'client/startup/incomingMessages.ts',
	'client/startup/roles.ts',
	'client/startup/slashCommands/index.ts',
	'client/startup/startup.ts',
	'client/startup/streamMessage/index.ts',
	'client/startup/watchClientVersion.ts',
	'client/providers/MeteorProvider.tsx',
	'client/views/root/AppLayout.tsx',
	'client/views/banners/BannerRegion.tsx',
	'client/views/cloud/CloudAnnouncementsRegion.tsx',
	'client/components/connectionStatus/ConnectionStatusBar.tsx',
	'client/components/AppLayoutThemeWrapper.tsx',
	'client/components/ActionManagerBusyState.tsx',
]);

// The screens the conference window loads lazily.
const conferenceScreens = toModuleSet([
	'client/views/conference/ConferenceRouteContent.tsx',
	'client/views/room/Room.tsx',
	'client/views/room/providers/RoomProvider.tsx',
	'client/views/room/providers/ChatProvider.tsx',
	'client/components/GazzodownText.tsx',
]);

type ModuleGraph = { getModuleInfo(id: string): { importedIds: readonly string[] } | null };

const importedBy = (roots: Set<string>, graph: ModuleGraph) => {
	// A set yields what is added to it while it is being iterated.
	const reached = new Set(roots);
	for (const id of reached) {
		graph.getModuleInfo(id)?.importedIds.forEach((importedId) => reached.add(importedId));
	}
	return reached;
};

let modulesOfBothPages: Set<string> | undefined;

/** Whether the main app starts with a module that the conference window also uses, so it goes where both download it. */
const isUsedByBothPages = (id: string, graph: ModuleGraph) => {
	if (!modulesOfBothPages) {
		const usedByConference = importedBy(conferenceScreens, graph);
		modulesOfBothPages = new Set([...importedBy(mainBootModules, graph)].filter((moduleId) => usedByConference.has(moduleId)));
	}
	return modulesOfBothPages.has(id);
};

const distOnly = new Set(distOnlyWorkspacePackages);

// Every other workspace package is compiled from its source, so the client needs no package build and edits to
// them hot-reload like app code. RC_WORKSPACE_DIST=1 reads them from dist instead.
type WorkspaceSource = { name: string; root: string; entry: string | undefined; subpaths: { subpath: string; entry: string }[] };

// The source file a package entry declared in dist is built from, so the client compiles it instead of the build.
const findSourceOf = (root: string, declared: string | undefined): string | undefined => {
	const source = declared?.replace(/^(\.\.?\/)?dist\//, 'src/').replace(/\.js$/, '');
	return source ? [`${source}.ts`, `${source}.tsx`].map((file) => join(root, file)).find((file) => existsSync(file)) : undefined;
};

type ExportTarget = string | { browser?: ExportTarget; import?: ExportTarget; default?: ExportTarget } | null | undefined;

const exportedFile = (target: ExportTarget): string | undefined =>
	typeof target === 'string' || !target ? (target ?? undefined) : exportedFile(target.browser ?? target.import ?? target.default);

// A package's subpath entries (`@rocket.chat/x/window`), declared in its `exports`, each with the source file it is built from.
const findSubpathSources = (root: string, exports: Record<string, ExportTarget> | undefined) =>
	Object.entries(typeof exports === 'object' && exports ? exports : {}).flatMap(([key, target]) => {
		if (!key.startsWith('./') || key.startsWith('./dist/') || key.includes('*')) return [];
		const entry = findSourceOf(root, exportedFile(target));
		return entry ? [{ subpath: key.slice(2), entry }] : [];
	});

const findWorkspaceSources = (): WorkspaceSource[] => {
	if (process.env.RC_WORKSPACE_DIST === '1') {
		return [];
	}

	return ['packages', 'ee/packages'].flatMap((dir) =>
		readdirSync(join(monorepoRoot, dir)).flatMap((folder) => {
			const root = join(monorepoRoot, dir, folder);
			const manifest = join(root, 'package.json');
			if (!existsSync(manifest) || !existsSync(join(root, 'src'))) return [];

			const { name, main, browser, exports } = JSON.parse(readFileSync(manifest, 'utf8'));
			if (distOnly.has(name)) return [];

			const declared: string | undefined = typeof browser === 'string' ? browser : main;
			const entry =
				findSourceOf(root, declared) ?? ['src/index.ts', 'src/index.tsx'].map((file) => join(root, file)).find((file) => existsSync(file));
			return [{ name, root, entry, subpaths: findSubpathSources(root, exports) }];
		}),
	);
};

const workspaceSources = findWorkspaceSources();

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

// A package's own entry, its subpath entries, and deep imports into its dist (`@rocket.chat/x/dist/y`) all land on its source.
const workspaceSourceAliases = workspaceSources.flatMap(({ name, root, entry, subpaths }) => [
	...(entry ? [{ find: new RegExp(`^${escapeRegExp(name)}$`), replacement: entry }] : []),
	...subpaths.map(({ subpath, entry }) => ({ find: new RegExp(`^${escapeRegExp(`${name}/${subpath}`)}$`), replacement: entry })),
	{ find: new RegExp(`^${escapeRegExp(name)}/dist/(.+)$`), replacement: `${join(root, 'src')}/$1` },
]);

const isServedFromSource = (dep: string) =>
	workspaceSources.some(
		({ name, entry, subpaths }) =>
			(dep === name && entry) || dep.startsWith(`${name}/dist/`) || subpaths.some(({ subpath }) => dep === `${name}/${subpath}`),
	);

// Linked workspace packages read from dist are CommonJS, which the dev server does not convert to ESM unless they
// are listed here. The production build handles the interop on its own.
const prebundledWorkspaceDeps = [
	'@rocket.chat/ai-search',
	'@rocket.chat/api-client',
	'@rocket.chat/apps-engine/definition/AppStatus',
	'@rocket.chat/apps-engine/definition/ui',
	'@rocket.chat/apps/dist/client/AppClientManager',
	'@rocket.chat/apps/dist/client/AppsEngineUIHost',
	'@rocket.chat/authorization/dist/AuthorizationUtils',
	'@rocket.chat/base64',
	'@rocket.chat/core-typings',
	'@rocket.chat/css-in-js',
	'@rocket.chat/ddp-client',
	'@rocket.chat/ddp-client/e2ee',
	'@rocket.chat/emitter',
	'@rocket.chat/favicon',
	'@rocket.chat/fuselage',
	'@rocket.chat/fuselage-forms',
	'@rocket.chat/fuselage-hooks',
	'@rocket.chat/fuselage-toastbar',
	'@rocket.chat/fuselage-ui-kit',
	'@rocket.chat/gazzodown',
	'@rocket.chat/gazzodown-alt',
	'@rocket.chat/i18n',
	'@rocket.chat/icons',
	'@rocket.chat/layout',
	'@rocket.chat/message-parser',
	'@rocket.chat/message-types',
	'@rocket.chat/mongo-adapter',
	'@rocket.chat/random',
	'@rocket.chat/rest-typings',
	'@rocket.chat/sha256',
	'@rocket.chat/styled',
	'@rocket.chat/tools',
	'@rocket.chat/ui-account',
	'@rocket.chat/ui-avatar',
	'@rocket.chat/ui-client',
	'@rocket.chat/ui-composer',
	'@rocket.chat/ui-conference',
	'@rocket.chat/ui-contacts',
	'@rocket.chat/ui-contexts',
	'@rocket.chat/ui-kit',
	'@rocket.chat/ui-registration',
	'@rocket.chat/ui-video-conf',
	'@rocket.chat/ui-voip',
];

export default defineConfig({
	root: here,
	publicDir: join(appRoot, '_public'),
	// Relative, so chunks, fonts and images resolve from wherever the entry is loaded: a CDN, a path prefix or the root.
	base: './',
	plugins: [
		staticBox(),
		react(),
		reactCompilerPlugin(),
		appFallbackResolve(),
		singlePackageFormat(),
		rocketchatInfo(),
		...(servedByServer ? [] : [nativeModules()]),
		...(servedByServer && process.env.BABEL_ENV === 'coverage' ? [coverage()] : []),
		devPage(),
		// Fuselage's `styled()` frames compile to static classes and CSS, so no Tamagui code ships to the browser.
		// `components` stays empty: warming up Fuselage evaluates its stylesheets outside this config and fails.
		tamaguiPlugin({
			config: join(fuselageRoot, 'src/tamagui.config.ts'),
			components: [],
			// The compiler only transforms the JSX under Vite's root; Fuselage's sources sit outside it.
			appSourceDirs: [join(fuselageRoot, 'src')],
			outputCSS: './.tamagui/zero/tamagui-zero.css',
			experimental: { zeroRuntime: true },
		}),
		zeroStylesheetLastInDev(),
		zeroStylesheetInBundle(),
	],
	resolve: {
		alias: [
			// Source reaches into swiper's internals through deep paths its `exports` field does not list.
			{ find: /^swiper\/swiper-react\.mjs$/, replacement: join(swiperRoot, 'swiper-react.mjs') },
			{ find: /^swiper\/modules\/index\.mjs$/, replacement: join(swiperRoot, 'modules/index.mjs') },
			{ find: /^swiper\/swiper\.css$/, replacement: join(swiperRoot, 'swiper.css') },
			{ find: /^swiper\/modules\/zoom\.css$/, replacement: join(swiperRoot, 'modules/zoom.css') },
			...workspaceSourceAliases,
		],
		dedupe: [
			'react',
			'react-dom',
			'i18next',
			'react-i18next',
			'@tanstack/react-query',
			'@rocket.chat/fuselage',
			'@react-aria/focus',
			'date-fns',
		],
	},
	define: {
		'process.env.TEST_MODE': JSON.stringify(process.env.TEST_MODE),
		'process.env.MESSAGE_MAX_PARSE_LENGTH': JSON.stringify(process.env.MESSAGE_MAX_PARSE_LENGTH),
	},
	css: {
		preprocessorOptions: {
			scss: {
				// Fuselage's stylesheets import the tokens as `~@rocket.chat/fuselage-tokens/...`, the webpack form.
				importers: [
					{
						findFileUrl: (url: string) => (url.startsWith('~') ? pathToFileURL(require.resolve(url.slice(1))) : null),
					},
				],
				charset: false,
			},
		},
		postcss: {
			plugins: [postcssEasyImport(), postcssCustomProperties({ preserve: true }), postcssMediaMinmax(), postcssNested(), autoprefixer()],
		},
	},
	optimizeDeps: {
		// The scan would otherwise also read the pages a client build left in `dist`.
		entries: [...clientPages],
		include: prebundledWorkspaceDeps.filter((dep) => !isServedFromSource(dep)),
	},
	server: {
		port: Number(process.env.PORT) || 3000,
		host: process.env.BIND_IP || '0.0.0.0',
		// Comma-separated hostnames to accept behind a reverse proxy (e.g. a federation test domain).
		allowedHosts: process.env.RC_DEV_ALLOWED_HOSTS?.split(','),
		strictPort: true,
		// The first page load finds what every page loads already compiled.
		warmup: { clientFiles: ['./entry.ts', ...[...mainBootModules, ...sharedBootModules].map((file) => relative(here, file))] },
		proxy: {
			...Object.fromEntries(serverRoutes.map((route) => [route, proxyTo()])),
			'/websocket': proxyTo({ ws: true }),
			'/sockjs': proxyTo({ ws: true }),
		},
	},
	build: {
		outDir: join(here, 'dist'),
		// `/assets` is a server route (logos, favicons), proxied in dev and preview.
		assetsDir: 'bundle',
		emptyOutDir: true,
		// Minify stylesheets without rewriting their values, so they render as written.
		cssMinify: 'esbuild',
		// The server's images ship without the maps, so its chunks must not point browsers at them; the build tarball
		// keeps them for loading by hand (see docs/features/web-client-hosting.md).
		sourcemap: servedByServer ? 'hidden' : true,
		// The server reads it to inject the entry and its preloads into the page it renders.
		manifest: true,
		// The polyfill is an inline script, which the server's Content-Security-Policy blocks.
		modulePreload: { polyfill: false },
		rolldownOptions: {
			input: clientPages.map((page) => join(here, page)),
			// Required by experimentalInlineCommonChunks.
			preserveEntrySignatures: false,
			output: {
				strictExecutionOrder: true,
				// What every page loads up front ships as a few chunks instead of dozens: the libraries apart, so their
				// chunk stays cached across releases, then the app code, then the routes the client imports as it starts.
				// `entriesAware` splits them by who loads each module, so a page doesn't download what only another one uses.
				codeSplitting: {
					// A small chunk shared by lazy screens ships inside each screen that uses it instead of as its own file,
					// so opening a screen takes one request without downloading code it does not use.
					experimentalInlineCommonChunks: { maxSize: 20_000, exclude: /\.(css|scss|sass|less|styl|stylus|pcss|postcss|sss)(\?|$)/ },
					groups: [
						// Its direct eval keeps the minifier from renaming anything in the chunk that holds it.
						{ name: 'libphonenumber', test: /[\\/]google-libphonenumber[\\/]/, priority: 4 },
						{ name: 'vendor', test: /node_modules/, tags: ['$initial'], entriesAware: true, priority: 3 },
						{ name: 'app', tags: ['$initial'], entriesAware: true, priority: 2 },
						{ name: 'boot', test: (id: string) => mainBootModules.has(id.split('?')[0]), priority: 0 },
						{
							name: (id: string, graph: ModuleGraph) =>
								sharedBootModules.has(id.split('?')[0]) || isUsedByBothPages(id, graph) ? 'boot-shared' : null,
							debugName: 'boot-shared',
							priority: 1,
						},
					],
				},
			},
		},
	},
});
