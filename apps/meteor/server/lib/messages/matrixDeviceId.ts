import { createHash } from 'node:crypto';

/** Identify the Matrix device without exposing the Rocket.Chat login token. */
export const matrixDeviceId = (hashedLoginToken: string): string =>
	`RC${createHash('sha256').update(`matrix-device:${hashedLoginToken}`).digest('hex').slice(0, 32)}`;
