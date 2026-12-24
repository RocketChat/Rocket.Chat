import type { IMessageSearchProvider, IRoom, IUser } from '@rocket.chat/core-typings';
import type { ServerMethods } from '@rocket.chat/ddp-client';
import { Meteor } from 'meteor/meteor';

import { methodDeprecationLogger } from '../../lib/deprecationWarningLogger';
import { SearchLogger } from '../../lib/search/logger/logger';
import type { IRawSearchResult, ISearchResult } from '../../lib/search/model/ISearchResult';
import { searchProviderService, validationService } from '../../lib/search/service';

declare module '@rocket.chat/ddp-client' {
	interface ServerMethods {
		'rocketchatSearch.getProvider'(): IMessageSearchProvider | undefined;
		'rocketchatSearch.search'(text: string, context: { uid?: IUser['_id']; rid: IRoom['_id'] }, payload: unknown): Promise<ISearchResult>;
	}
}

export const getActiveSearchProvider = (): IMessageSearchProvider | undefined => {
	const provider = searchProviderService.activeProvider;
	if (!provider) {
		return undefined;
	}

	return {
		key: provider.key,
		description: provider.i18nDescription,
		icon: provider.iconName,
		resultTemplate: provider.resultTemplate,
		supportsSuggestions: provider.supportsSuggestions,
		suggestionItemTemplate: provider.suggestionItemTemplate,
		settings: Object.fromEntries(Object.values(provider.settingsAsMap).map((setting) => [setting.key, setting.value] as const)),
	};
};

Meteor.methods<ServerMethods>({
	/**
	 * Get the current provider with key, description, resultTemplate, suggestionItemTemplate and settings (as Map)
	 */
	'rocketchatSearch.getProvider'() {
		methodDeprecationLogger.method('rocketchatSearch.getProvider', '10.0.0', '/v1/chat.getSearchProvider');
		return getActiveSearchProvider();
	},
	/**
	 * Search using the current search provider and check if results are valid for the user. The search result has
	 * the format `{messages:{start:0,numFound:1,docs:[{...}]},users:{...},rooms:{...}}`
	 * @param text the search text
	 * @param context the context (uid, rid)
	 * @param payload custom payload (e.g. for paging)
	 */
	async 'rocketchatSearch.search'(text, context, payload) {
		methodDeprecationLogger.method('rocketchatSearch.search', '10.0.0', '/v1/chat.search');
		payload = payload !== null ? payload : undefined; // TODO is this cleanup necessary?

		if (!searchProviderService.activeProvider) {
			throw new Error('Provider currently not active');
		}

		SearchLogger.debug({ msg: 'search', text, context, payload });

		const userId = Meteor.userId();
		if (!userId) {
			throw new Error('User not logged in');
		}

		return new Promise<IRawSearchResult>((resolve, reject) => {
			void searchProviderService.activeProvider?.search(userId, text, context, payload, (error, data) => {
				if (error) {
					return reject(error);
				}

				return resolve(data);
			});
		}).then((result) => validationService.validateSearchResult(result));
	},
});
