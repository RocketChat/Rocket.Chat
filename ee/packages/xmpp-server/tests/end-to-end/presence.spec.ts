import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';

import { retry } from '../../../../../apps/meteor/tests/data/retry.js';
import { federationPolling, uniqueSuffix } from './helper/config.js';
import { capsOf, isPresenceFrom } from './helper/predicates.js';
import type { Predicate } from './helper/predicates.js';
import {
	connectSession,
	createLocalUser,
	findUser,
	overrideSetting,
	setSetting,
	setStatus,
	teardown,
	waitForDirectMessageWith,
	waitForMessage,
} from './helper/rocketchat.js';
import type { LocalUser, RocketChat } from './helper/rocketchat.js';
import { assertFederationReachable, registerXmppUser, serviceStats, setupSuite } from './helper/suite.js';
import type { XmppUser } from './helper/xmpp-client.js';

const SETTING_PROPAGATION_MS = 2000;
const DELIVERY_WINDOW_MS = 4000;
const PROBE_REPLY_MS = 1000;

const isSubscriptionReply =
	(from: string, type: 'subscribe' | 'subscribed' | 'unsubscribed'): Predicate =>
	(stanza) =>
		isPresenceFrom(from)(stanza) && stanza.attrs.type === type;

const isAvailabilityFrom =
	(from: string): Predicate =>
	(stanza) =>
		isPresenceFrom(from)(stanza) && [undefined, 'unavailable'].includes(stanza.attrs.type);

describe('XMPP federation: presence', () => {
	let rc: RocketChat;
	let alice: XmppUser;
	let bob: XmppUser;
	let local: LocalUser;

	/** Resolves once the service refuses a subscription request from `stranger` again, i.e. presence is back on. */
	const waitForPresenceEnabled = (stranger: XmppUser) =>
		retry(
			'presence to be enabled',
			async () => {
				const after = stranger.cursor();
				await stranger.sendPresence({ to: local.jid, type: 'subscribe' });
				await stranger.waitFor(isSubscriptionReply(local.jid, 'unsubscribed'), 'the subscription refusal', {
					after,
					timeoutMs: PROBE_REPLY_MS,
				});
			},
			federationPolling,
		);

	before(async () => {
		rc = await setupSuite();
		await overrideSetting(rc, 'XMPP_Server_Presence_Enabled', true);
		alice = await registerXmppUser(rc, 'alice');
		bob = await registerXmppUser(rc, 'bob');
		await assertFederationReachable(rc, alice);
		local = await createLocalUser(rc, 'presence');
		await connectSession(rc, local);

		// Only a DM partner may subscribe, and the XMPP server only relays presence along a subscription
		const text = `hello ${uniqueSuffix()}`;
		await alice.sendChat(local.jid, text);
		const dm = await waitForDirectMessageWith(rc, local, alice.bareJid);
		await waitForMessage(local, dm, text);
	});

	after(() => teardown(rc));

	it('auto-accepts a subscription request from a DM partner and subscribes back (R3)', async () => {
		const after = alice.cursor();
		await alice.sendPresence({ to: local.jid, type: 'subscribe' });
		await alice.waitFor(isSubscriptionReply(local.jid, 'subscribed'), 'the subscription approval', { after });
		await alice.waitFor(isSubscriptionReply(local.jid, 'subscribe'), 'the reciprocal subscription request', { after });
	});

	it('refuses a subscription request from a user without a DM (R3)', async () => {
		await bob.sendPresence({ to: local.jid, type: 'subscribe' });
		await bob.waitFor(isSubscriptionReply(local.jid, 'unsubscribed'), 'the subscription refusal');
		assert.equal(bob.received(isSubscriptionReply(local.jid, 'subscribed')).length, 0);
	});

	it('answers no subscription request while presence is off (R5)', async () => {
		// An XMPP server may swallow a request for a subscription it already holds, so this contact holds none
		const carol = await registerXmppUser(rc, 'carol');
		try {
			await setSetting(rc, 'XMPP_Server_Presence_Enabled', false);
			await sleep(SETTING_PROPAGATION_MS);

			const after = carol.cursor();
			await carol.sendPresence({ to: local.jid, type: 'subscribe' });
			await sleep(DELIVERY_WINDOW_MS);
			const answers = carol.received(
				(stanza) => isPresenceFrom(local.jid)(stanza) && ['subscribed', 'subscribe', 'unsubscribed'].includes(stanza.attrs.type),
				after,
			);
			assert.equal(answers.length, 0);
		} finally {
			await setSetting(rc, 'XMPP_Server_Presence_Enabled', true);
			await waitForPresenceEnabled(carol);
		}
	});

	it('relays a Rocket.Chat status change to subscribed contacts (R1)', async () => {
		const after = alice.cursor();
		await setStatus(local, 'away');
		await alice.waitFor((stanza) => isPresenceFrom(local.jid)(stanza) && stanza.getChildText('show') === 'away', 'presence show=away', {
			after,
		});
	});

	it("applies a contact's presence to their Rocket.Chat user (R2)", async () => {
		await alice.sendPresence({ to: local.jid, show: 'dnd' });
		await retry(
			"alice's status to become busy",
			async () => {
				assert.equal((await findUser(rc, alice.bareJid))?.status, 'busy');
			},
			federationPolling,
		);
	});

	it("keeps a contact's presence when they send a message (R2)", async () => {
		await alice.sendPresence({ to: local.jid, show: 'dnd' });
		await retry(
			"alice's status to become busy",
			async () => {
				assert.equal((await findUser(rc, alice.bareJid))?.status, 'busy');
			},
			federationPolling,
		);

		const text = `still busy ${uniqueSuffix()}`;
		await alice.sendChat(local.jid, text);
		const dm = await waitForDirectMessageWith(rc, local, alice.bareJid);
		await waitForMessage(local, dm, text);
		assert.equal((await findUser(rc, alice.bareJid))?.status, 'busy');
	});

	it("sends the user's presence with caps when the contact's server probes (R8)", async () => {
		// The XMPP server probes only a contact the user is subscribed to, so this contact subscribes for the first time
		const dora = await registerXmppUser(rc, 'dora');
		const text = `hello from dora ${uniqueSuffix()}`;
		await dora.sendChat(local.jid, text);
		await waitForMessage(local, await waitForDirectMessageWith(rc, local, dora.bareJid), text);
		const decodedProbes = async () => (await serviceStats())?.decoded['presence.probe'] ?? 0;
		const probesAtSubscription = await decodedProbes();
		const subscribed = dora.cursor();
		await dora.sendPresence({ to: local.jid, type: 'subscribe' });
		await dora.waitFor(isSubscriptionReply(local.jid, 'subscribed'), 'the subscription approval', { after: subscribed });

		// The approval's own presences settle first, so the one after logging in again answers that login's probe: the
		// presence that follows the approval (presence R7), and the answer to any probe the XMPP server sends on it
		await dora.waitFor(isAvailabilityFrom(local.jid), "the local user's presence after the approval", { after: subscribed });
		await sleep(PROBE_REPLY_MS);
		await retry(
			"the approval's probes to be answered",
			async () => {
				const probes = (await decodedProbes()) - probesAtSubscription;
				assert.ok(dora.received(isAvailabilityFrom(local.jid), subscribed).length > probes);
			},
			federationPolling,
		);

		const probesBefore = await decodedProbes();
		const loggedIn = dora.cursor();
		await dora.logInAgain();

		const presence = await dora.waitFor(isAvailabilityFrom(local.jid), "the local user's presence after logging in again", {
			after: loggedIn,
		});
		const caps = capsOf(presence);
		assert.ok(caps, `no caps on ${presence.toString()}`);
		assert.equal(caps.node, 'https://rocket.chat');
		assert.ok((await decodedProbes()) > probesBefore, 'the XMPP server sent no probe');
	});
});
