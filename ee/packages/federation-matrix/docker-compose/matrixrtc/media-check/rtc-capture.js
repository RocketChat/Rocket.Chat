// Injected into every page and frame by media-check.mts before any of their scripts run: keeps every
// RTCPeerConnection the page creates (livekit-client in Rocket.Chat, Element Call in its iframe) and
// exposes `window.__mediaCheckStats()`, which returns their WebRTC stats in a plain, serialisable form.
(() => {
	if (globalThis.__mediaCheckStats || typeof globalThis.RTCPeerConnection !== 'function') {
		return;
	}

	const Native = globalThis.RTCPeerConnection;
	const connections = [];

	class CapturedPeerConnection extends Native {
		constructor(...args) {
			super(...args);
			connections.push({ pc: this, createdAt: Date.now() });
		}
	}

	globalThis.RTCPeerConnection = CapturedPeerConnection;
	if (globalThis.webkitRTCPeerConnection) {
		globalThis.webkitRTCPeerConnection = CapturedPeerConnection;
	}

	const pick = (report, keys) => {
		const out = {};
		for (const key of keys) {
			if (report[key] !== undefined) {
				out[key] = report[key];
			}
		}
		return out;
	};

	const INBOUND = [
		'id',
		'kind',
		'mid',
		'trackIdentifier',
		'packetsReceived',
		'packetsLost',
		'bytesReceived',
		'jitter',
		'framesDecoded',
		'framesReceived',
		'framesDropped',
		'frameWidth',
		'frameHeight',
		'framesPerSecond',
		'freezeCount',
		'totalFreezesDuration',
		'totalSamplesReceived',
		'concealedSamples',
		'silentConcealedSamples',
		'audioLevel',
		'totalAudioEnergy',
		'totalSamplesDuration',
	];
	const OUTBOUND = [
		'id',
		'kind',
		'mid',
		'packetsSent',
		'bytesSent',
		'framesEncoded',
		'framesSent',
		'frameWidth',
		'frameHeight',
		'framesPerSecond',
	];

	globalThis.__mediaCheckStats = async () => {
		const result = [];
		for (const [index, { pc, createdAt }] of connections.entries()) {
			const entry = {
				index,
				createdAt,
				connectionState: pc.connectionState,
				iceConnectionState: pc.iceConnectionState,
				inbound: [],
				outbound: [],
				remoteCandidate: undefined,
			};
			if (pc.connectionState !== 'closed') {
				try {
					const receivers = new Map(pc.getReceivers().map((receiver) => [receiver.track.id, receiver.track]));
					const stats = await pc.getStats();
					let selectedPair;
					stats.forEach((report) => {
						if (report.type === 'inbound-rtp') {
							const track = receivers.get(report.trackIdentifier);
							entry.inbound.push({
								...pick(report, INBOUND),
								trackMuted: track?.muted,
								trackReadyState: track?.readyState,
							});
						} else if (report.type === 'outbound-rtp') {
							entry.outbound.push(pick(report, OUTBOUND));
						} else if (report.type === 'transport' && report.selectedCandidatePairId) {
							selectedPair = report.selectedCandidatePairId;
						}
					});
					const pair = selectedPair && stats.get(selectedPair);
					const remote = pair && stats.get(pair.remoteCandidateId);
					if (remote) {
						entry.remoteCandidate = `${remote.protocol} ${remote.address ?? remote.ip}:${remote.port}`;
					}
				} catch (error) {
					entry.error = String(error);
				}
			}
			result.push(entry);
		}
		return result;
	};
})();
