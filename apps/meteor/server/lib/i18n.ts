import {
	availableTranslationNamespaces,
	defaultFallbackLng,
	defaultTranslationNamespace,
	extractTranslationNamespaces,
} from '@rocket.chat/i18n';
import languages from '@rocket.chat/i18n/dist/languages';

import { i18n } from '../../lib/i18n';

void i18n.init({
	lng: 'en',
	fallbackLng: defaultFallbackLng,
	load: 'currentOnly',
	defaultNS: defaultTranslationNamespace,
	ns: availableTranslationNamespaces,
	nsSeparator: '.',
	resources: Object.fromEntries(
		languages.map((language) => [
			language,
			extractTranslationNamespaces(
				// TODO: commonjs is terrible but we don't have esm build yet
				// oxlint-disable-next-line import-x/no-dynamic-require, @typescript-eslint/no-require-imports
				require(`@rocket.chat/i18n/dist/resources/${language}.i18n.json`) as unknown as Record<string, string>,
			),
		]),
	),
});

const languageResourceJSONs = new Map<string, string>();

/** A supported language's translation file, serialized as JSON for clients; `undefined` for an unsupported language. */
export function getLanguageResourceJSON(lng: string): string | undefined {
	if (!languages.includes(lng)) {
		return undefined;
	}

	let json = languageResourceJSONs.get(lng);
	if (json === undefined) {
		// oxlint-disable-next-line import-x/no-dynamic-require, @typescript-eslint/no-require-imports
		json = JSON.stringify(require(`@rocket.chat/i18n/dist/resources/${lng}.i18n.json`));
		languageResourceJSONs.set(lng, json);
	}

	return json;
}

export { i18n };
