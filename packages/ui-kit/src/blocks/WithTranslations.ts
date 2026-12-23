import * as z from 'zod';

export const withTranslationsShape = {
	i18n: z
		.object({
			key: z.string(),
			ns: z.string().optional(),
			args: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
		})
		.optional(),
};
