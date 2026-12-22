import * as z from 'zod';

export const CloudRegistrationStatusSchema = z.object({
	email: z.string(),
	token: z.string(),
	uniqueId: z.string(),
	workspaceId: z.string(),
	workspaceRegistered: z.boolean(),
});

export type CloudRegistrationStatus = z.infer<typeof CloudRegistrationStatusSchema>;

export const CloudRegistrationIntentDataSchema = z.object({
	device_code: z.string(),
	user_code: z.string(),
	verification_url: z.string().optional(),
	interval: z.number(),
	expires_in: z.number(),
});

export type CloudRegistrationIntentData = z.infer<typeof CloudRegistrationIntentDataSchema>;

export const CloudConfirmationPollDataPendingSchema = z.object({
	status: z.literal('authorization_pending'),
});

export const CloudConfirmationPollDataSuccessSchema = z.object({
	successful: z.boolean(),
	payload: z.object({
		workspaceId: z.string(),
		client_name: z.string(),
		client_id: z.string(),
		client_secret: z.string(),
		redirect_uris: z.array(z.string()),
		publicKey: z.string(),
		client_secret_expires_at: z.number(),
		registration_client_uri: z.string(),
		licenseData: z.object({
			version: z.number(),
			address: z.string(),
			license: z.string(),
			updatedAt: z.string(),
			modules: z.string().optional(),
			expireAt: z.string(),
		}),
	}),
});

export const CloudConfirmationPollDataSchema = z.union([CloudConfirmationPollDataPendingSchema, CloudConfirmationPollDataSuccessSchema]);

export type CloudConfirmationPollData = z.infer<typeof CloudConfirmationPollDataSchema>;
