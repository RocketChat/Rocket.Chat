// Checks that audio and video flow both ways in federated MatrixRTC calls between the servers of this
// environment, judging by each browser's WebRTC stats rather than by what the pages show. See README.md
// next to this file for what it checks and how to run it.

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { chromium } from 'playwright';
import type { Browser, BrowserContext, BrowserContextOptions, Frame, Locator, Page } from 'playwright';

type Mode = 'compatibility' | 'matrix_2_0';
type ScenarioName = 'rc1-rc2' | 'rc1-hs1' | 'three-way' | 'hs1-control';
type Starter = 'rc' | 'element';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MODES: readonly Mode[] = ['compatibility', 'matrix_2_0'];
const SCENARIOS: readonly ScenarioName[] = ['rc1-rc2', 'rc1-hs1', 'three-way', 'hs1-control'];

// Fixtures of seed.sh and seed-interop.sh, and the admins the compose file creates.
const RC_ADMIN = { user: 'admin', password: 'admin' };
const ALICE = {
	name: 'alice@rc1',
	base: 'https://rc1',
	user: 'alice',
	password: 'Alice-MatrixRTC-1',
	mxid: '@alice:rc1',
};
const CAROL = {
	name: 'carol@rc2',
	base: 'https://rc2',
	user: 'carol',
	password: 'Carol-MatrixRTC-2',
	mxid: '@carol:rc2',
};
const ELENA = {
	name: 'elena@hs1',
	user: 'elena',
	password: 'Elena-MatrixRTC-3',
	mxid: '@elena:hs1',
};
// Second Element user of the hs1-control scenario, which creates both users through hs1's admin API.
const FIONA = {
	name: 'fiona@hs1',
	user: 'fiona',
	password: 'Fiona-MatrixRTC-4',
	mxid: '@fiona:hs1',
};
// Registered by the hs1 container (password = username).
const HS1_ADMIN = { user: 'admin', password: 'admin' };
type ElementUser = typeof FIONA;
const CONTROL_ALIAS = '#matrixrtc-hs1-control:hs1';
const HS1 = 'https://hs1';
const ELEMENT = 'https://element';
const GROUP_ALIAS = '#matrixrtc-interop:hs1';

// Thresholds for "working well", over the sampling window.
const MIN_VIDEO_FPS = 5;
const MAX_LOSS_RATIO = 0.05;
const MAX_CONCEALMENT_RATIO = 0.1;
const MUTED_FRACTION = 0.2;
const RESTORED_FRACTION = 0.5;

// ---------------------------------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------------------------------

const { values: args } = parseArgs({
	options: {
		'mode': { type: 'string', default: 'compatibility' },
		'scenario': { type: 'string', multiple: true },
		'start-from': { type: 'string', default: 'rc' },
		'sample-seconds': { type: 'string', default: '15' },
		'channel': { type: 'string', default: 'chrome' },
		'headed': { type: 'boolean', default: false },
		'ignore-https-errors': { type: 'boolean', default: false },
		'skip-settings': { type: 'boolean', default: false },
		'dry-run': { type: 'boolean', default: false },
		'out': { type: 'string' },
		'help': { type: 'boolean', default: false },
	},
});

if (args.help) {
	console.log(`Usage: node media-check/media-check.mts [options]
  --mode compatibility|matrix_2_0   MatrixRTC mode set on rc1 and rc2 (and Element Call) first   [compatibility]
  --scenario rc1-rc2|rc1-hs1|three-way|hs1-control   repeatable                                  [rc1-rc2 rc1-hs1]
  --start-from rc|element           who places the rc1-hs1 call                                  [rc]
  --sample-seconds N                media sampling window                                         [15]
  --channel chrome|chromium|msedge  browser Playwright drives                                    [chrome]
  --headed                          show the browsers
  --ignore-https-errors             accept certificates the browser doesn't trust (mkcert CA not installed)
  --skip-settings                   leave Federation_Service_MatrixRTC_Mode as it is
  --dry-run                         check logins, settings access and stats capture; place no call
  --out DIR                         report directory                       [media-check/results/<time>-<mode>]`);
	process.exit(0);
}

const mode = args.mode as Mode;
if (!MODES.includes(mode)) {
	throw new Error(`--mode must be one of ${MODES.join(', ')}`);
}
const scenarios = (args.scenario ?? ['rc1-rc2', 'rc1-hs1']) as ScenarioName[];
for (const name of scenarios) {
	if (!SCENARIOS.includes(name)) {
		throw new Error(`--scenario must be one of ${SCENARIOS.join(', ')}`);
	}
}
const startFrom = args['start-from'] as Starter;
// Every scenario but the hs1-only control call involves both Rocket.Chat servers.
const needsRc = args['dry-run'] || scenarios.some((name) => name !== 'hs1-control');
const sampleSeconds = Number(args['sample-seconds']);
const outDir = path.resolve(args.out ?? path.join(HERE, 'results', `${new Date().toISOString().replace(/[:.]/g, '-')}-${mode}`));

// ---------------------------------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------------------------------

type Check = { name: string; ok: boolean; detail?: unknown };

type ScenarioReport = {
	scenario: ScenarioName;
	mode: Mode;
	startedAt: string;
	participants: string[];
	checks: Check[];
	media: Record<string, ParticipantMedia>;
	screenshots: string[];
	consoleErrors: Record<string, string[]>;
	error?: string;
	ok: boolean;
};

const report = {
	mode,
	dryRun: args['dry-run'],
	startedAt: new Date().toISOString(),
	environment: {} as Record<string, unknown>,
	settings: {} as Record<string, unknown>,
	scenarios: [] as ScenarioReport[],
	checks: [] as Check[],
	ok: false,
};

const log = (...parts: unknown[]) => console.log(`[media-check ${new Date().toISOString().slice(11, 19)}]`, ...parts);

const check = (list: Check[], name: string, ok: boolean, detail?: unknown): boolean => {
	list.push({ name, ok, ...(detail !== undefined && { detail }) });
	log(`${ok ? 'PASS' : 'FAIL'} ${name}`);
	return ok;
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------------------------------------------------------------------------------------------------
// HTTP: Rocket.Chat REST and the Matrix client-server API
// ---------------------------------------------------------------------------------------------------

type RcAuth = { base: string; userId: string; token: string };

const rcApi = async <T,>(auth: RcAuth | { base: string }, method: string, endpoint: string, body?: unknown): Promise<T> => {
	const headers: Record<string, string> = {
		'Content-Type': 'application/json',
	};
	if ('token' in auth) {
		headers['X-User-Id'] = auth.userId;
		headers['X-Auth-Token'] = auth.token;
	}
	const res = await fetch(`${auth.base}/api/v1/${endpoint}`, {
		method,
		headers,
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	const json = (await res.json().catch(() => ({}))) as T & {
		success?: boolean;
	};
	if (!res.ok) {
		throw new Error(`${method} ${auth.base}/api/v1/${endpoint}: HTTP ${res.status} ${JSON.stringify(json)}`);
	}
	return json;
};

const rcLogin = async (base: string, user: string, password: string): Promise<RcAuth> => {
	const res = await rcApi<{ data: { userId: string; authToken: string } }>({ base }, 'POST', 'login', { user, password });
	return { base, userId: res.data.userId, token: res.data.authToken };
};

/** `apiPath` is under /_matrix, unless it starts with `_synapse/` (the admin API). */
const mxApi = async <T,>(token: string, method: string, apiPath: string, body?: unknown): Promise<T> => {
	const url = apiPath.startsWith('_synapse/') ? `${HS1}/${apiPath}` : `${HS1}/_matrix/${apiPath}`;
	const res = await fetch(url, {
		method,
		headers: {
			'Content-Type': 'application/json',
			'Authorization': `Bearer ${token}`,
		},
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	const json = (await res.json().catch(() => ({}))) as T;
	if (!res.ok) {
		throw new Error(`${method} ${url}: HTTP ${res.status} ${JSON.stringify(json)}`);
	}
	return json;
};

const mxLogin = async (user: string, password: string): Promise<string> => {
	const res = await fetch(`${HS1}/_matrix/client/v3/login`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
			type: 'm.login.password',
			identifier: { type: 'm.id.user', user },
			password,
			device_id: 'MEDIACHECKAPI',
		}),
	});
	const json = (await res.json()) as { access_token?: string };
	if (!json.access_token) {
		throw new Error(`hs1 login ${user}: ${JSON.stringify(json)}`);
	}
	return json.access_token;
};

type RcRoom = {
	_id: string;
	t: string;
	federation?: { mrid?: string };
	usernames?: string[];
	federated?: boolean;
};

const rcRooms = async (auth: RcAuth): Promise<RcRoom[]> => (await rcApi<{ update: RcRoom[] }>(auth, 'GET', 'rooms.get')).update;

const rcRoomByMrid = async (auth: RcAuth, mrid: string): Promise<RcRoom> => {
	const room = (await rcRooms(auth)).find((r) => r.federation?.mrid === mrid);
	if (!room) {
		throw new Error(`no room mirroring ${mrid} on ${auth.base}; run ./seed.sh and ./seed-interop.sh`);
	}
	return room;
};

/** The federated DM between `auth`'s user and `peer` (a Matrix user id), as seed.sh or seed-interop.sh made it. */
const rcDirectWith = async (auth: RcAuth, peer: string): Promise<RcRoom> => {
	const room = (await rcRooms(auth)).find((r) => r.t === 'd' && r.federation?.mrid && r.usernames?.includes(peer));
	if (!room?.federation?.mrid) {
		throw new Error(`no federated DM with ${peer} on ${auth.base}; run the seed scripts`);
	}
	return room;
};

const setMode = async (): Promise<void> => {
	for (const base of [ALICE.base, CAROL.base]) {
		const admin = await rcLogin(base, RC_ADMIN.user, RC_ADMIN.password);
		const enabled = await rcApi<{ value: unknown }>(admin, 'GET', 'settings/Federation_Service_MatrixRTC_Enabled');
		const current = await rcApi<{ value: unknown }>(admin, 'GET', 'settings/Federation_Service_MatrixRTC_Mode');
		report.settings[base] = {
			Federation_Service_MatrixRTC_Enabled: enabled.value,
			before: current.value,
		};
		if (args['dry-run'] || args['skip-settings']) {
			continue;
		}
		if (current.value !== mode) {
			await rcApi(admin, 'POST', 'settings/Federation_Service_MatrixRTC_Mode', {
				value: mode,
			});
		}
		const after = await rcApi<{ value: unknown }>(admin, 'GET', 'settings/Federation_Service_MatrixRTC_Mode');
		(report.settings[base] as Record<string, unknown>).after = after.value;
		if (after.value !== mode) {
			throw new Error(`${base} kept Federation_Service_MatrixRTC_Mode at ${String(after.value)}: is it set by OVERWRITE_SETTING_?`);
		}
	}
};

// ---------------------------------------------------------------------------------------------------
// WebRTC stats
// ---------------------------------------------------------------------------------------------------

type InboundRtp = {
	id: string;
	kind: 'audio' | 'video';
	trackIdentifier?: string;
	packetsReceived?: number;
	packetsLost?: number;
	framesDecoded?: number;
	frameWidth?: number;
	frameHeight?: number;
	freezeCount?: number;
	totalSamplesReceived?: number;
	concealedSamples?: number;
	silentConcealedSamples?: number;
	audioLevel?: number;
	totalAudioEnergy?: number;
	trackMuted?: boolean;
};
type OutboundRtp = {
	id: string;
	kind: 'audio' | 'video';
	packetsSent?: number;
	framesEncoded?: number;
	frameWidth?: number;
};
type PeerConnectionStats = {
	index: number;
	connectionState: string;
	inbound: InboundRtp[];
	outbound: OutboundRtp[];
	remoteCandidate?: string;
};
type Snapshot = { at: number; connections: Map<string, PeerConnectionStats> };

declare global {
	interface Window {
		__mediaCheckStats?: () => Promise<PeerConnectionStats[]>;
	}
}

const snapshot = async (pages: Page[]): Promise<Snapshot> => {
	const connections = new Map<string, PeerConnectionStats>();
	for (const [pageIndex, page] of pages.entries()) {
		if (page.isClosed()) {
			continue;
		}
		for (const [frameIndex, frame] of page.frames().entries()) {
			const stats = await frame.evaluate(() => window.__mediaCheckStats?.() ?? []).catch(() => []);
			for (const pc of stats) {
				connections.set(`p${pageIndex}/f${frameIndex}/pc${pc.index}`, pc);
			}
		}
	}
	return { at: Date.now(), connections };
};

type StreamFlow = {
	key: string;
	kind: 'audio' | 'video';
	remoteCandidate?: string;
	fps?: number;
	frameWidth?: number;
	frameHeight?: number;
	freezes?: number;
	packets: number;
	lossRatio: number;
	concealmentRatio?: number;
	energyPerSecond?: number;
	audioLevel?: number;
	trackMuted?: boolean;
	healthy: boolean;
};

type Flow = {
	seconds: number;
	inbound: StreamFlow[];
	outbound: { kind: string; perSecond: number; frameWidth?: number }[];
	connectionStates: string[];
};

const delta = (a?: number, b?: number) => (b ?? 0) - (a ?? 0);

const flowBetween = (before: Snapshot, after: Snapshot): Flow => {
	const seconds = (after.at - before.at) / 1000;
	const inbound: StreamFlow[] = [];
	const outbound: Flow['outbound'] = [];
	for (const [pcKey, pc] of after.connections) {
		const prev = before.connections.get(pcKey);
		for (const stream of pc.inbound) {
			const old = prev?.inbound.find((s) => s.id === stream.id);
			const packets = delta(old?.packetsReceived, stream.packetsReceived);
			const lost = Math.max(0, delta(old?.packetsLost, stream.packetsLost));
			const lossRatio = packets + lost > 0 ? lost / (packets + lost) : 0;
			const key = `${pcKey}/${stream.id}`;
			if (stream.kind === 'video') {
				const fps = delta(old?.framesDecoded, stream.framesDecoded) / seconds;
				inbound.push({
					key,
					kind: 'video',
					remoteCandidate: pc.remoteCandidate,
					fps: Math.round(fps * 10) / 10,
					frameWidth: stream.frameWidth,
					frameHeight: stream.frameHeight,
					freezes: delta(old?.freezeCount, stream.freezeCount),
					packets,
					lossRatio,
					trackMuted: stream.trackMuted,
					healthy: fps >= MIN_VIDEO_FPS && (stream.frameWidth ?? 0) > 0 && lossRatio <= MAX_LOSS_RATIO,
				});
			} else {
				const samples = delta(old?.totalSamplesReceived, stream.totalSamplesReceived);
				// Silence the sender chose not to send (DTX) is concealed too, and isn't a defect.
				const concealed =
					delta(old?.concealedSamples, stream.concealedSamples) - delta(old?.silentConcealedSamples, stream.silentConcealedSamples);
				const concealmentRatio = samples > 0 ? concealed / samples : 1;
				const energyPerSecond = delta(old?.totalAudioEnergy, stream.totalAudioEnergy) / seconds;
				inbound.push({
					key,
					kind: 'audio',
					remoteCandidate: pc.remoteCandidate,
					packets,
					lossRatio,
					concealmentRatio: Math.round(concealmentRatio * 1000) / 1000,
					energyPerSecond,
					audioLevel: stream.audioLevel,
					trackMuted: stream.trackMuted,
					healthy:
						packets > 0 && samples > 0 && energyPerSecond > 0 && concealmentRatio <= MAX_CONCEALMENT_RATIO && lossRatio <= MAX_LOSS_RATIO,
				});
			}
		}
		for (const stream of pc.outbound) {
			const old = prev?.outbound.find((s) => s.id === stream.id);
			const perSecond =
				stream.kind === 'video'
					? delta(old?.framesEncoded, stream.framesEncoded) / seconds
					: delta(old?.packetsSent, stream.packetsSent) / seconds;
			outbound.push({
				kind: stream.kind,
				perSecond: Math.round(perSecond * 10) / 10,
				frameWidth: stream.frameWidth,
			});
		}
	}
	return {
		seconds,
		inbound,
		outbound,
		connectionStates: [...after.connections.values()].map((pc) => pc.connectionState),
	};
};

const measure = async (pages: Page[], seconds: number): Promise<Flow> => {
	const before = await snapshot(pages);
	await sleep(seconds * 1000);
	return flowBetween(before, await snapshot(pages));
};

const videoRate = (flow: Flow) => flow.inbound.filter((s) => s.kind === 'video').reduce((sum, s) => sum + (s.fps ?? 0), 0);
const audioEnergy = (flow: Flow) => flow.inbound.filter((s) => s.kind === 'audio').reduce((sum, s) => sum + (s.energyPerSecond ?? 0), 0);

// ---------------------------------------------------------------------------------------------------
// Participants
// ---------------------------------------------------------------------------------------------------

type ParticipantMedia = {
	flow?: Flow;
	verdict?: {
		video: number;
		audio: number;
		publishingVideo: boolean;
		publishingAudio: boolean;
	};
};

type Participant = {
	name: string;
	kind: 'rc' | 'element';
	context: BrowserContext;
	home: Page;
	/** Where the call runs: Rocket.Chat's call window, or the Element page with Element Call in a frame. */
	callPage?: Page;
	callId?: string;
	rcAuth?: RcAuth;
	consoleErrors: string[];
	setMic(on: boolean): Promise<void>;
	setCamera(on: boolean): Promise<void>;
	leave(): Promise<void>;
};

let browser: Browser | undefined;

const newContext = async (storageState?: BrowserContextOptions['storageState']) => {
	if (!browser) {
		throw new Error('the browser is not running');
	}
	const context = await browser.newContext({
		ignoreHTTPSErrors: args['ignore-https-errors'],
		permissions: ['camera', 'microphone'],
		viewport: { width: 1280, height: 800 },
		storageState,
	});
	await context.addInitScript({ path: path.join(HERE, 'rtc-capture.js') });
	return context;
};

const watchConsole = (page: Page, sink: string[]) => {
	page.on('console', (message) => {
		if (message.type() === 'error' && sink.length < 100) {
			sink.push(`${new URL(page.url()).host}: ${message.text().slice(0, 500)}`);
		}
	});
	page.on('pageerror', (error) => sink.length < 100 && sink.push(`${new URL(page.url()).host} pageerror: ${error.message.slice(0, 500)}`));
};

/** A Rocket.Chat user's browser, signed in with a REST login token as the web client stores it. */
const openRc = async (who: typeof ALICE): Promise<Participant> => {
	const auth = await rcLogin(who.base, who.user, who.password);
	const host = new URL(who.base).hostname;
	const expires = new Date(Date.now() + 86_400_000).toISOString();
	const context = await newContext({
		cookies: [
			{
				name: 'rc_uid',
				value: auth.userId,
				domain: host,
				path: '/',
				expires: -1,
				httpOnly: false,
				secure: true,
				sameSite: 'Lax',
			},
			{
				name: 'rc_token',
				value: auth.token,
				domain: host,
				path: '/',
				expires: -1,
				httpOnly: false,
				secure: true,
				sameSite: 'Lax',
			},
		],
		origins: [
			{
				origin: who.base,
				localStorage: [
					{ name: 'userLanguage', value: 'en' },
					{ name: 'Meteor.loginToken', value: auth.token },
					{ name: 'Meteor.loginTokenExpires', value: expires },
					{ name: 'Meteor.userId', value: auth.userId },
				],
			},
		],
	});
	const consoleErrors: string[] = [];
	context.on('page', (page) => watchConsole(page, consoleErrors));
	const home = await context.newPage();
	await home.goto(`${who.base}/home`);

	const participant: Participant = {
		name: who.name,
		kind: 'rc',
		context,
		home,
		rcAuth: auth,
		consoleErrors,
		async setMic(on) {
			const button = callControls(participant).getByRole('button', {
				name: 'Mute',
				exact: true,
			});
			// Pressed while muted.
			if ((await button.getAttribute('aria-pressed')) === String(on)) {
				await button.click();
			}
			await waitAttribute(button, 'aria-pressed', String(!on));
		},
		async setCamera(on) {
			const button = callControls(participant).getByRole('button', {
				name: 'Camera',
				exact: true,
			});
			// Pressed while the camera is on.
			if ((await button.getAttribute('aria-pressed')) !== String(on)) {
				await button.click();
			}
			await waitAttribute(button, 'aria-pressed', String(on));
		},
		async leave() {
			await callControls(participant)
				.getByRole('button', { name: /^(Leave call|End call with .+)$/ })
				.click();
		},
	};
	return participant;
};

const callControls = (participant: Participant): Locator => {
	if (!participant.callPage) {
		throw new Error(`${participant.name} is not in a call`);
	}
	return participant.callPage.locator('footer[aria-label="Call controls"]');
};

const waitAttribute = async (locator: Locator, name: string, value: string, timeout = 15_000) => {
	const start = Date.now();
	while ((await locator.getAttribute(name)) !== value) {
		if (Date.now() - start > timeout) {
			throw new Error(`${name} never became ${value}`);
		}
		await sleep(250);
	}
};

/** An Element user's browser, signed in through Element's own login form. */
const openElement = async (who: ElementUser = ELENA): Promise<Participant> => {
	const context = await newContext();
	// Element Call reads its mode from this setting (or its config.json); Element passes it none.
	await context.addInitScript((rtcMode) => {
		if (location.origin === 'https://element') {
			localStorage.setItem('matrix-setting-matrix-rtc-mode', JSON.stringify(rtcMode));
		}
	}, mode);
	await context.route('**/widgets/element-call/config.json', async (route) => {
		const response = await route.fetch();
		const config = (await response.json().catch(() => ({}))) as Record<string, unknown>;
		await route.fulfill({
			response,
			json: { ...config, matrix_rtc_mode: mode },
		});
	});
	const consoleErrors: string[] = [];
	context.on('page', (page) => watchConsole(page, consoleErrors));
	const home = await context.newPage();
	await home.goto(`${ELEMENT}/#/login`);
	await home.locator('#mx_LoginForm_username').fill(who.user);
	await home.locator('#mx_LoginForm_password').fill(who.password);
	await home.getByRole('button', { name: 'Sign in', exact: true }).click();
	// After the first sign-in the account has a cryptographic identity, and every new browser is asked
	// to confirm it. The fixture's rooms are unencrypted, so the identity is reset instead.
	const cantConfirm = home.getByRole('button', { name: "Can't confirm?", exact: true });
	const signedIn = home.waitForURL(/#\/(home|room)/, { timeout: 60_000 }).then(() => 'home' as const);
	if ((await Promise.race([signedIn, cantConfirm.waitFor({ timeout: 60_000 }).then(() => 'confirm' as const)])) === 'confirm') {
		await cantConfirm.click();
		await home.getByRole('button', { name: 'Continue', exact: true }).click();
		await home.locator('input[type="password"]').fill(who.password);
		await home.getByRole('button', { name: 'Continue', exact: true }).click();
		// The "Device verified" screen goes away on its own once Element moves on.
		await home
			.getByRole('button', { name: 'Done', exact: true })
			.click({ timeout: 10_000 })
			.catch(() => undefined);
	}
	await home.waitForURL(/#\/(home|room)/, { timeout: 60_000 }).catch(async (error: unknown) => {
		await home.screenshot({ path: path.join(outDir, `element-login-${who.user}.png`) }).catch(() => undefined);
		throw error;
	});
	// A new device is offered key backup in a popover over the room list.
	const notNow = home.getByRole('button', { name: 'Not now', exact: true });
	if (
		await notNow.waitFor({ timeout: 5000 }).then(
			() => true,
			() => false,
		)
	) {
		await notNow.click();
	}

	const participant: Participant = {
		name: who.name,
		kind: 'element',
		context,
		home,
		callPage: home,
		consoleErrors,
		async setMic(on) {
			await setSwitch(await elementCallFrame(home), 'incall_mute', on);
		},
		async setCamera(on) {
			await setSwitch(await elementCallFrame(home), 'incall_videomute', on);
		},
		async leave() {
			await (await elementCallFrame(home)).getByRole('button', { name: 'End call', exact: true }).click();
		},
	};
	return participant;
};

const elementCallFrame = async (page: Page, timeout = 60_000): Promise<Frame> => {
	const start = Date.now();
	for (;;) {
		const frame = page.frames().find((f) => f.url().includes('/widgets/element-call/'));
		if (frame) {
			return frame;
		}
		if (Date.now() - start > timeout) {
			throw new Error('Element Call never opened');
		}
		await sleep(500);
	}
};

/** Element Call's mic and camera buttons are switches, checked while the device is on. */
const setSwitch = async (frame: Frame, testId: string, on: boolean) => {
	const control = frame.locator(`[data-testid="${testId}"][role="switch"]`).first();
	if ((await control.getAttribute('aria-checked')) !== String(on)) {
		await control.click();
	}
	await waitAttribute(control, 'aria-checked', String(on));
};

// ---------------------------------------------------------------------------------------------------
// Placing and joining calls
// ---------------------------------------------------------------------------------------------------

/** The preflight's device toggles read `Mic On` / `Cam Off`; both are turned on before the call. */
const preflightDevicesOn = async (page: Page) => {
	for (const device of ['Mic', 'Cam']) {
		const off = page.getByRole('button', {
			name: `${device} Off`,
			exact: true,
		});
		if (await off.isVisible().catch(() => false)) {
			await off.click();
		}
	}
};

const inCallMembers = (page: Page) => page.getByRole('button', { name: /\d+ (person|people) in the call/ });

/** Starts a call from Rocket.Chat's call window: a direct call rings, a call in a room is just started. */
const rcStartCall = async (participant: Participant, rid: string) => {
	const page = await participant.context.newPage();
	await page.goto(`${participant.rcAuth?.base}/conference/new?rid=${rid}`);
	await preflightDevicesOn(page);
	await page.getByRole('button', { name: /^(Call .+|Start call)$/ }).click();
	await page.waitForURL(/\/conference\/[^/?]+$/, { timeout: 30_000 });
	await inCallMembers(page).waitFor({ timeout: 30_000 });
	participant.callPage = page;
	participant.callId = new URL(page.url()).pathname.split('/').pop();
};

/** Answers or joins from the navbar's ongoing-calls list, as a callee does. */
const rcJoinFromOngoingCalls = async (participant: Participant, timeout: number) => {
	const { home } = participant;
	const button = home.getByRole('button', { name: /^\d+ ongoing calls?$/ });
	await button.waitFor({ timeout });
	const list = home.getByRole('list', { name: 'Ongoing calls', exact: true });
	// A ring opens the list by itself and the button toggles it, so a ring arriving just after a click closes it again.
	for (let attempt = 0; attempt < 5 && !(await list.isVisible()); attempt++) {
		if ((await button.getAttribute('aria-expanded')) !== 'true') {
			await button.click();
		}
		await list.waitFor({ timeout: 2_000 }).catch(() => undefined);
	}
	// The call opens in a window of its own, or in this tab where the browser refuses the window.
	const newWindow = participant.context.waitForEvent('page', { timeout: 30_000 });
	const sameTab = home.waitForURL(/\/conference\/[^/?]+/, { timeout: 30_000 }).then(() => home);
	newWindow.catch(() => undefined);
	sameTab.catch(() => undefined);
	// Calls from earlier runs stay listed; the one ringing now is the one to answer.
	const ringingItem = list.getByRole('listitem').filter({ hasText: 'Ringing' });
	const target = (await ringingItem.count()) > 0 ? ringingItem.first().getByRole('link') : list.getByRole('link').first();
	await target.click();
	const page = await Promise.any([newWindow, sameTab]).catch(async (error: unknown) => {
		await mkdir(outDir, { recursive: true });
		await home.screenshot({ path: path.join(outDir, `${participant.name.replace('@', '-')}-join-not-opened.png`) });
		throw error;
	});
	await page.waitForLoadState('domcontentloaded');
	const join = page.getByRole('button', { name: 'Join call', exact: true });
	if (
		await join.waitFor({ timeout: 10_000 }).then(
			() => true,
			() => false,
		)
	) {
		await preflightDevicesOn(page);
		await join.click();
	}
	await inCallMembers(page).waitFor({ timeout: 30_000 });
	participant.callPage = page;
	participant.callId = new URL(page.url()).pathname.split('/').pop();
};

/** Joins the room's ongoing call from the room header, going through Element Call's lobby if it shows one. */
const elementJoinCall = async (participant: Participant, roomId: string) => {
	const page = participant.home;
	await page.goto(`${ELEMENT}/#/room/${roomId}`);
	const ringToast = page.getByText(/^(Incoming (video|voice) call|Group call started)$/);
	const joinButton = page.locator('[data-testid="join-call-button"]');
	await joinButton.waitFor({ timeout: 60_000 });
	const ringSeen = await ringToast.isVisible().catch(() => false);
	await joinButton.click();
	await enterElementCall(page);
	return { ringSeen };
};

/** Starts a call in the room from the header's video call button; in a DM, Element Call rings. */
const elementStartCall = async (participant: Participant, roomId: string) => {
	const page = participant.home;
	await page.goto(`${ELEMENT}/#/room/${roomId}`);
	await page.getByRole('button', { name: 'Video call', exact: true }).first().click();
	await enterElementCall(page);
};

const enterElementCall = async (page: Page) => {
	const frame = await elementCallFrame(page);
	const lobbyJoin = frame.locator('[data-testid="lobby_joinCall"]');
	const inCall = frame.locator('[data-testid="incall_mute"]').first();
	await lobbyJoin.or(inCall).first().waitFor({ timeout: 60_000 });
	if (await lobbyJoin.isVisible()) {
		await lobbyJoin.click();
	}
	await inCall.waitFor({ timeout: 60_000 });
};

const devicesOn = async (participant: Participant) => {
	await participant.setMic(true);
	await participant.setCamera(true);
};

// ---------------------------------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------------------------------

const screenshot = async (scenario: ScenarioReport, participant: Participant, step: string) => {
	const page = participant.callPage ?? participant.home;
	if (page.isClosed()) {
		return;
	}
	const file = path.join(outDir, `${scenario.scenario}-${participant.name.replace('@', '-')}-${step}.png`);
	await page.screenshot({ path: file }).catch(() => undefined);
	scenario.screenshots.push(path.relative(outDir, file));
};

const checkMediaFlows = async (scenario: ScenarioReport, participants: Participant[]) => {
	const flows = await Promise.all(participants.map((p) => measure([p.callPage as Page], sampleSeconds)));
	const expected = participants.length - 1;
	for (const [i, participant] of participants.entries()) {
		const flow = flows[i];
		const video = flow.inbound.filter((s) => s.kind === 'video' && s.healthy).length;
		const audio = flow.inbound.filter((s) => s.kind === 'audio' && s.healthy).length;
		const publishingVideo = flow.outbound.some((s) => s.kind === 'video' && s.perSecond >= MIN_VIDEO_FPS);
		const publishingAudio = flow.outbound.some((s) => s.kind === 'audio' && s.perSecond > 0);
		scenario.media[participant.name] = {
			flow,
			verdict: { video, audio, publishingVideo, publishingAudio },
		};
		check(scenario.checks, `${participant.name} publishes video`, publishingVideo);
		check(scenario.checks, `${participant.name} publishes audio`, publishingAudio);
		check(
			scenario.checks,
			`${participant.name} receives ${expected} smooth video stream(s) (>= ${MIN_VIDEO_FPS} fps, loss <= ${MAX_LOSS_RATIO})`,
			video >= expected,
			{
				healthy: video,
				streams: flow.inbound.filter((s) => s.kind === 'video'),
			},
		);
		check(
			scenario.checks,
			`${participant.name} receives ${expected} clean audio stream(s) (concealment <= ${MAX_CONCEALMENT_RATIO}, loss <= ${MAX_LOSS_RATIO})`,
			audio >= expected,
			{
				healthy: audio,
				streams: flow.inbound.filter((s) => s.kind === 'audio'),
			},
		);
	}
};

/** Turns a device of `actor` off and on again, and checks `observer` stops and resumes getting it. */
const checkMuteReflected = async (scenario: ScenarioReport, actor: Participant, observer: Participant, device: 'mic' | 'camera') => {
	const pages = [observer.callPage as Page];
	const rate = device === 'mic' ? audioEnergy : videoRate;
	const toggle = (on: boolean) => (device === 'mic' ? actor.setMic(on) : actor.setCamera(on));

	const baseline = rate(await measure(pages, 5));
	await toggle(false);
	await sleep(3000);
	const muted = rate(await measure(pages, 5));
	await screenshot(scenario, observer, `${actor.name.replace('@', '-')}-${device}-off`);
	await toggle(true);
	await sleep(4000);
	const restored = rate(await measure(pages, 6));

	const detail = { baseline, muted, restored };
	check(
		scenario.checks,
		`${observer.name} stops getting ${actor.name}'s ${device} when it is turned off`,
		baseline > 0 && muted <= baseline * MUTED_FRACTION,
		detail,
	);
	check(
		scenario.checks,
		`${observer.name} gets ${actor.name}'s ${device} again when it is turned on`,
		restored >= baseline * RESTORED_FRACTION,
		detail,
	);
};

const conferenceStatus = async (participant: Participant) => {
	if (!participant.rcAuth || !participant.callId) {
		return undefined;
	}
	// Asked as the participant: the endpoint answers only the call's members and those who can read its room.
	const info = await rcApi<{ status: number; users?: unknown[] }>(
		participant.rcAuth,
		'GET',
		`video-conference.info?callId=${participant.callId}`,
	);
	return info.status;
};

/** Element's compat memberships: state `org.matrix.msc3401.call.member`, emptied on leave. */
const activeCallMembersOnHs1 = async (roomId: string): Promise<string[]> => {
	const token = await mxLogin(ELENA.user, ELENA.password);
	const state = await mxApi<{ type: string; state_key: string; content: Record<string, unknown> }[]>(
		token,
		'GET',
		`client/v3/rooms/${encodeURIComponent(roomId)}/state`,
	);
	return state.filter((e) => e.type === 'org.matrix.msc3401.call.member' && Object.keys(e.content).length > 0).map((e) => e.state_key);
};

const leaveAndCheck = async (scenario: ScenarioReport, participants: Participant[], matrixRoomId?: string) => {
	for (const participant of [...participants].reverse()) {
		await participant.leave();
		await sleep(3000);
		const after = await snapshot([participant.callPage as Page]);
		const open = [...after.connections.values()].filter((pc) => pc.connectionState !== 'closed').length;
		check(scenario.checks, `${participant.name} closes its peer connections on leaving`, open === 0, { open });
		await screenshot(scenario, participant, 'left');
	}

	for (const participant of participants.filter((p) => p.kind === 'rc')) {
		let status: number | undefined;
		const start = Date.now();
		// An emptied conference ends after a short grace period.
		while (Date.now() - start < 45_000) {
			status = await conferenceStatus(participant);
			if (status !== undefined && status >= 2) {
				break;
			}
			await sleep(3000);
		}
		check(scenario.checks, `the conference on ${participant.rcAuth?.base} ends`, status !== undefined && status >= 2, {
			callId: participant.callId,
			status,
		});
	}

	if (matrixRoomId && mode === 'compatibility') {
		let members: string[] = [];
		const start = Date.now();
		while (Date.now() - start < 30_000) {
			members = await activeCallMembersOnHs1(matrixRoomId);
			if (members.length === 0) {
				break;
			}
			await sleep(3000);
		}
		check(scenario.checks, 'no call memberships are left in the Matrix room (as hs1 sees it)', members.length === 0, { members });
	}
};

// ---------------------------------------------------------------------------------------------------
// Scenarios
// ---------------------------------------------------------------------------------------------------

/** A room of two hs1 users, with Element's power levels, for a call that involves no Rocket.Chat server. */
const ensureControlRoom = async (): Promise<string> => {
	const admin = await mxLogin(HS1_ADMIN.user, HS1_ADMIN.password);
	for (const who of [ELENA, FIONA]) {
		const exists = await mxApi(admin, 'GET', `client/v3/profile/${encodeURIComponent(who.mxid)}`).then(
			() => true,
			() => false,
		);
		if (!exists) {
			await mxApi(admin, 'PUT', `_synapse/admin/v2/users/${encodeURIComponent(who.mxid)}`, {
				password: who.password,
				displayname: who.name,
			});
		}
	}
	const elena = await mxLogin(ELENA.user, ELENA.password);
	const fiona = await mxLogin(FIONA.user, FIONA.password);
	const existing = await mxApi<{ room_id: string }>(elena, 'GET', `client/v3/directory/room/${encodeURIComponent(CONTROL_ALIAS)}`).catch(
		() => undefined,
	);
	const roomId =
		existing?.room_id ??
		(
			await mxApi<{ room_id: string }>(elena, 'POST', 'client/v3/createRoom', {
				preset: 'private_chat',
				name: 'MatrixRTC hs1 control',
				room_alias_name: CONTROL_ALIAS.slice(1).split(':')[0],
				invite: [FIONA.mxid],
				power_level_content_override: { events: { 'org.matrix.msc3401.call.member': 0, 'm.room.power_levels': 100 } },
			})
		).room_id;
	await mxApi(fiona, 'POST', `client/v3/join/${encodeURIComponent(roomId)}`, {});
	return roomId;
};

const runScenario = async (name: ScenarioName) => {
	const scenario: ScenarioReport = {
		scenario: name,
		mode,
		startedAt: new Date().toISOString(),
		participants: [],
		checks: [],
		media: {},
		screenshots: [],
		consoleErrors: {},
		ok: false,
	};
	report.scenarios.push(scenario);
	log(`---- ${name} (${mode})`);
	const participants: Participant[] = [];

	try {
		if (name === 'rc1-rc2') {
			const alice = await openRc(ALICE);
			const carol = await openRc(CAROL);
			participants.push(alice, carol);
			const dm = await rcDirectWith(alice.rcAuth as RcAuth, CAROL.mxid);
			await rcStartCall(alice, dm._id);
			await rcJoinFromOngoingCalls(carol, 60_000);
			check(scenario.checks, `${carol.name} was rung and answered`, true);
			await Promise.all(participants.map(devicesOn));
			await sleep(3000);
			await Promise.all(participants.map((p) => screenshot(scenario, p, 'in-call')));
			await checkMediaFlows(scenario, participants);
			await checkMuteReflected(scenario, alice, carol, 'mic');
			await checkMuteReflected(scenario, alice, carol, 'camera');
			await checkMuteReflected(scenario, carol, alice, 'mic');
			await checkMuteReflected(scenario, carol, alice, 'camera');
			await leaveAndCheck(scenario, participants);
		}

		if (name === 'rc1-hs1') {
			const alice = await openRc(ALICE);
			const elena = await openElement();
			participants.push(alice, elena);
			const dm = await rcDirectWith(alice.rcAuth as RcAuth, ELENA.mxid);
			const mrid = dm.federation?.mrid as string;
			if (startFrom === 'rc') {
				await rcStartCall(alice, dm._id);
				const { ringSeen } = await elementJoinCall(elena, mrid);
				scenario.checks.push({
					name: `${elena.name} saw the ring toast (informational)`,
					ok: true,
					detail: { ringSeen },
				});
			} else {
				await elementStartCall(elena, mrid);
				await rcJoinFromOngoingCalls(alice, 60_000);
				check(scenario.checks, `${alice.name} was rung and answered`, true);
			}
			await Promise.all(participants.map(devicesOn));
			await sleep(3000);
			await Promise.all(participants.map((p) => screenshot(scenario, p, 'in-call')));
			await checkMediaFlows(scenario, participants);
			await checkMuteReflected(scenario, alice, elena, 'mic');
			await checkMuteReflected(scenario, alice, elena, 'camera');
			await checkMuteReflected(scenario, elena, alice, 'mic');
			await checkMuteReflected(scenario, elena, alice, 'camera');
			await leaveAndCheck(scenario, participants, mrid);
		}

		if (name === 'hs1-control') {
			const roomId = await ensureControlRoom();
			const elena = await openElement(ELENA);
			const fiona = await openElement(FIONA);
			participants.push(elena, fiona);
			await elementStartCall(elena, roomId);
			await elementJoinCall(fiona, roomId);
			await Promise.all(participants.map(devicesOn));
			await sleep(3000);
			await Promise.all(participants.map((p) => screenshot(scenario, p, 'in-call')));
			await checkMediaFlows(scenario, participants);
			await checkMuteReflected(scenario, elena, fiona, 'mic');
			await checkMuteReflected(scenario, elena, fiona, 'camera');
			await leaveAndCheck(scenario, participants, roomId);
		}

		if (name === 'three-way') {
			const alice = await openRc(ALICE);
			const carol = await openRc(CAROL);
			const elena = await openElement();
			participants.push(alice, carol, elena);
			const token = await mxLogin(ELENA.user, ELENA.password);
			const { room_id: mrid } = await mxApi<{ room_id: string }>(
				token,
				'GET',
				`client/v3/directory/room/${encodeURIComponent(GROUP_ALIAS)}`,
			);
			const room = await rcRoomByMrid(alice.rcAuth as RcAuth, mrid);
			await rcStartCall(alice, room._id);
			// A call in a room rings nobody: carol finds it in the list, which polls.
			await rcJoinFromOngoingCalls(carol, 90_000);
			await elementJoinCall(elena, mrid);
			await Promise.all(participants.map(devicesOn));
			await sleep(5000);
			await Promise.all(participants.map((p) => screenshot(scenario, p, 'in-call')));
			await checkMediaFlows(scenario, participants);
			await leaveAndCheck(scenario, participants, mrid);
		}
	} catch (error) {
		scenario.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
		log(`ERROR in ${name}: ${scenario.error}`);
		await Promise.all(participants.map((p) => screenshot(scenario, p, 'error')));
	} finally {
		scenario.participants = participants.map((p) => p.name);
		for (const p of participants) {
			scenario.consoleErrors[p.name] = p.consoleErrors;
			await p.context.close().catch(() => undefined);
		}
		scenario.ok = !scenario.error && scenario.checks.every((c) => c.ok);
	}
};

/** Everything that can be checked without placing a call, e.g. while the servers lack licences. */
/**
 * Whether the browser hands out its fake camera and microphone. On macOS the system asks the app
 * that started the browser for microphone access, and until it is granted the request never settles.
 */
const checkFakeDevices = async () => {
	const context = await newContext();
	try {
		const page = await context.newPage();
		await page.goto(`${HS1}/_matrix/client/versions`);
		const tracks = await Promise.race([
			page.evaluate(async () => {
				const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
				const kinds = stream.getTracks().map((track) => track.kind);
				stream.getTracks().forEach((track) => track.stop());
				return kinds.sort().join(',');
			}),
			sleep(15_000).then(() => 'timeout'),
		]).catch((error: unknown) => String(error));
		check(
			report.checks,
			'the browser opens its fake camera and microphone',
			tracks === 'audio,video',
			tracks === 'timeout'
				? 'getUserMedia never settled: grant microphone access to the app that runs this script (System Settings > Privacy & Security > Microphone)'
				: tracks,
		);
	} finally {
		await context.close().catch(() => undefined);
	}
};

const dryRun = async () => {
	const { checks } = report;

	const elementContext = await newContext();
	const probe = await elementContext.newPage();
	await probe.goto(`${ELEMENT}/widgets/element-call/index.html`);
	const topLevel = await probe.evaluate(async () => {
		new RTCPeerConnection();
		return (await window.__mediaCheckStats?.())?.length ?? -1;
	});
	check(checks, 'stats capture sees a peer connection created by a page', topLevel === 1, { connections: topLevel });
	await probe.setContent(`<iframe src="${ELEMENT}/widgets/element-call/index.html"></iframe>`);
	const frame = probe.frames().find((f) => f !== probe.mainFrame());
	await frame?.waitForLoadState('domcontentloaded');
	const child = frame
		? await frame.evaluate(async () => {
				new RTCPeerConnection();
				return (await window.__mediaCheckStats?.())?.length ?? -1;
			})
		: -1;
	check(checks, 'stats capture sees a peer connection created in a frame (as Element Call runs)', child === 1, { connections: child });
	await elementContext.close();

	try {
		const elena = await openElement();
		check(checks, `${ELENA.name} signs in to Element`, true);
		await elena.home.waitForTimeout(3000);
		await elena.home.screenshot({
			path: path.join(outDir, 'dry-run-element.png'),
		});
		await elena.context.close();
	} catch (error) {
		check(checks, `${ELENA.name} signs in to Element`, false, String(error));
	}

	for (const who of [ALICE, CAROL]) {
		try {
			const participant = await openRc(who);
			await participant.home.waitForTimeout(5000);
			const signedIn = !(await participant.home.getByRole('button', { name: 'Login', exact: true }).isVisible());
			check(checks, `${who.name} is signed in to the web client with a REST token`, signedIn);
			await participant.home.screenshot({
				path: path.join(outDir, `dry-run-${who.user}.png`),
			});
			await participant.context.close();
		} catch (error) {
			check(checks, `${who.name} is signed in to the web client with a REST token`, false, String(error).slice(0, 400));
		}
	}
};

const environment = async () => {
	const get = async (url: string) => {
		const res = await fetch(url).catch((error: unknown) => ({
			ok: false,
			status: String(error),
			json: async () => undefined,
		}));
		return {
			ok: res.ok,
			status: res.status,
			body: await res.json().catch(() => undefined),
		};
	};
	for (const base of needsRc ? [ALICE.base, CAROL.base] : []) {
		const info = await get(`${base}/api/info`);
		const federation = await get(`${base}/_matrix/federation/v1/version`);
		report.environment[base] = {
			version: (info.body as { version?: string } | undefined)?.version,
			federation: federation.status,
		};
		check(report.checks, `${base} answers`, info.ok);
		check(report.checks, `${base} has federation on (needs a valid licence)`, federation.ok, federation.status);
	}
	const synapse = await get(`${HS1}/_matrix/federation/v1/version`);
	const versions = await get(`${HS1}/_matrix/client/versions`);
	const features = (versions.body as { unstable_features?: Record<string, boolean> } | undefined)?.unstable_features ?? {};
	const element = await fetch(`${ELEMENT}/version`)
		.then((res) => (res.ok ? res.text() : undefined))
		.catch(() => undefined);
	const jwt = await fetch(`${HS1}/livekit/jwt/healthz`).then(
		(res) => res.status,
		() => 0,
	);
	report.environment.hs1 = {
		synapse: synapse.body,
		sticky: features['org.matrix.msc4354'],
		element: element?.trim(),
		jwtHealth: jwt,
	};
	if (scenarios.some((s) => s !== 'rc1-rc2') || args['dry-run']) {
		check(report.checks, 'hs1 advertises sticky events (org.matrix.msc4354)', features['org.matrix.msc4354'] === true);
		check(report.checks, 'hs1 lk-jwt-service is healthy', jwt === 200, jwt);
		check(report.checks, 'Element is up', element !== undefined);
	}
};

// ---------------------------------------------------------------------------------------------------

await mkdir(outDir, { recursive: true });
log(`mode ${mode}; report in ${outDir}`);

try {
	await environment();
	if (needsRc) {
		try {
			await setMode();
			check(
				report.checks,
				`Federation_Service_MatrixRTC_Mode is readable${args['dry-run'] || args['skip-settings'] ? '' : ` and set to ${mode}`} on both servers`,
				true,
				report.settings,
			);
		} catch (error) {
			check(report.checks, 'Federation_Service_MatrixRTC_Mode through the REST API', false, String(error).slice(0, 500));
		}
	}

	browser = await chromium.launch({
		channel: args.channel,
		headless: !args.headed,
		args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'],
	});
	report.environment.browser = `${args.channel} ${browser.version()}`;
	await checkFakeDevices();

	if (args['dry-run']) {
		await dryRun();
	} else if (report.checks.every((c) => c.ok)) {
		for (const name of scenarios) {
			await runScenario(name);
		}
	} else {
		log('environment checks failed; no call placed');
	}
} finally {
	await browser?.close();
	report.ok = report.checks.every((c) => c.ok) && report.scenarios.every((s) => s.ok);
	await writeFile(path.join(outDir, 'report.json'), `${JSON.stringify(report, null, '\t')}\n`);
	log(`${report.ok ? 'ALL PASSED' : 'FAILED'}; report: ${path.join(outDir, 'report.json')}`);
}

process.exitCode = report.ok ? 0 : 1;
