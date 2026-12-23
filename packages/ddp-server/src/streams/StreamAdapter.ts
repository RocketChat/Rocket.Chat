import type { StreamNames } from '@rocket.chat/ddp-client';
import { Streamer } from '@rocket.chat/streamer';
import type { DDPSubscription, Connection, StreamerOptions, TransformMessage } from '@rocket.chat/streamer';
import WebSocket from 'ws';

import { encodeChanged, encodeStreamEvent, preframe } from '../codec';
import { isEmpty } from '../lib/utils';
import type { Server } from '../Server';
import type { Session } from '../Session';

type StreamConstructor = new <N extends StreamNames>(name: N, options?: StreamerOptions) => Streamer<N>;

export const createStreamAdapter = (server: Server): StreamConstructor =>
	class Stream<N extends StreamNames> extends Streamer<N> {
		registerPublication(name: string, fn: (eventName: string, options: boolean | { useCollection?: boolean; args?: any }) => void): void {
			server.publish(name, fn);
		}

		registerMethod(methods: Record<string, (eventName: string, ...args: any[]) => any>): void {
			server.methods(methods);
		}

		changedPayload(collection: string, id: string, fields: Record<string, any>): string | false {
			return !isEmpty(fields) && encodeChanged(collection, id, fields);
		}

		override async sendToManySubscriptions(
			subscriptions: Set<DDPSubscription>,
			origin: Connection | undefined,
			eventName: string,
			args: any[],
			getMsg: string | TransformMessage,
		): Promise<void> {
			if (typeof getMsg === 'function') {
				return super.sendToManySubscriptions(subscriptions, origin, eventName, args, getMsg);
			}

			const frames = preframe(getMsg, () => encodeStreamEvent(this.subscriptionName, eventName, args));

			for (const { subscription } of subscriptions) {
				// Every publication in this process is our Publication, so its client is our Session.
				const session = subscription.client as Session;

				if (session.ws.readyState !== WebSocket.OPEN) {
					subscription.stop();
					session.ws.close();
					continue;
				}

				if (this.retransmitToSelf === false && origin && origin === subscription.connection) {
					continue;
				}

				if (!(await this.isEmitAllowed(subscription, eventName, ...args))) {
					continue;
				}

				try {
					await session.sendFrames(frames);
				} catch (error: any) {
					if (error.code === 'ERR_STREAM_DESTROYED') {
						console.warn('Trying to send data to destroyed stream, closing connection.');

						if (session.ws.readyState !== WebSocket.OPEN) {
							subscription.stop();
							session.ws.close();
						}
					}
					console.error('Error trying to send data to stream.', error);
				}
			}
		}
	};
