import * as z from 'zod';

export const VideoConferenceCapabilitiesSchema = z.object({
	mic: z.boolean().optional(),
	cam: z.boolean().optional(),
	title: z.boolean().optional(),
	persistentChat: z.boolean().optional(),
	/**
	 * When true, the call is rendered embedded inside Rocket.Chat (via an
	 * SFU like LiveKit) rather than handed off to an external URL/popup.
	 * Consumers gate URL-generation on the inverse: URL-based providers
	 * (Jitsi/Meet/Zoom) leave this false/undefined.
	 */
	embedded: z
		.boolean()
		.optional()
		.describe(
			'When true, the call is rendered embedded inside Rocket.Chat (via an\nSFU like LiveKit) rather than handed off to an external URL/popup.\nConsumers gate URL-generation on the inverse: URL-based providers\n(Jitsi/Meet/Zoom) leave this false/undefined.',
		),
});

export type VideoConferenceCapabilities = z.infer<typeof VideoConferenceCapabilitiesSchema>;
