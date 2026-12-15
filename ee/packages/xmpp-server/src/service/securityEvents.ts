import { Banner } from '@rocket.chat/core-services';
import { BannerPlatform } from '@rocket.chat/core-typings';
import type { ExtractDataToParams, IServerEvents, XmppAuditServerEventKey, XmppPeerRejectionReason } from '@rocket.chat/core-typings';
import type { Logger } from '@rocket.chat/logger';
import { ServerEvents } from '@rocket.chat/models';

/** The one banner that tells administrators a peer was refused for its certificate */
export const PEER_REJECTED_BANNER_ID = 'xmpp-peer-rejected';

/** How long the same refusal stays quiet once administrators have been told about it */
const RENOTIFY_AFTER_MS = 60 * 60 * 1000;

const BANNER_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

/** Records a federation security event in the audit log (fmn-spiral-6 accounting R1); a failure is logged, never thrown. */
export const recordSecurityEvent = async <K extends XmppAuditServerEventKey>(
	logger: Logger,
	key: K,
	data: ExtractDataToParams<IServerEvents[K]>,
): Promise<void> => {
	try {
		await ServerEvents.createAuditServerEvent(key, data, { type: 'system', reason: 'xmpp-federation' });
	} catch (err) {
		logger.error({ msg: 'Failed to record an XMPP security event', event: key, err });
	}
};

/**
 * Tells administrators, through a banner, that a peer was refused for its certificate (fmn-spiral-6 accounting R2).
 * The same domain and reason are told again only after an hour, so a peer retrying does not flood them.
 */
export class PeerRejectionNotifier {
	private readonly lastNotified = new Map<string, number>();

	constructor(
		private readonly logger: Logger,
		private readonly now: () => number = Date.now,
	) {}

	async notify(domain: string, reason: XmppPeerRejectionReason): Promise<void> {
		const key = `${domain}|${reason}`;
		const now = this.now();
		const last = this.lastNotified.get(key);
		if (last !== undefined && now - last < RENOTIFY_AFTER_MS) {
			return;
		}
		this.lastNotified.set(key, now);

		try {
			await Banner.create({
				_id: PEER_REJECTED_BANNER_ID,
				platform: [BannerPlatform.Web],
				roles: ['admin'],
				createdBy: 'system',
				createdAt: new Date(now),
				startAt: new Date(now),
				expireAt: new Date(now + BANNER_LIFETIME_MS),
				surface: 'banner',
				view: {
					viewId: PEER_REJECTED_BANNER_ID,
					appId: 'banner-core',
					blocks: [
						{
							type: 'section',
							blockId: PEER_REJECTED_BANNER_ID,
							text: {
								type: 'plain_text',
								text: `Federation with ${domain} was refused: its server certificate could not be verified (${reason}).`,
								i18n: { key: 'XMPP_Peer_certificate_refused', args: { domain, reason } },
								emoji: false,
							},
						},
					],
				},
			});
			await Banner.discardDismissal(PEER_REJECTED_BANNER_ID);
		} catch (err) {
			this.logger.error({ msg: 'Failed to notify administrators of a refused XMPP peer', domain, err });
		}
	}
}
