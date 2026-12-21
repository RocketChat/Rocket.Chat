import type { IAppServerOrchestrator } from '@rocket.chat/apps';
import type { IUIKitInteraction } from '@rocket.chat/apps-engine/definition/uikit';
import type { IUser } from '@rocket.chat/apps-engine/definition/users';
import { UiInteractionBridge as AppsEngineUiInteractionBridge } from '@rocket.chat/apps/dist/server/bridges/UiInteractionBridge';
import { api } from '@rocket.chat/core-services';
import { Logger } from '@rocket.chat/logger';
import type * as UiKit from '@rocket.chat/ui-kit';

import { isComposerInteraction } from '../../../lib/uikit/composerInteractions';
import { recordInteractionView } from '../../../lib/uikit/recordedViews';
import { reportInvalidInteractionBlocks } from '../../../lib/uikit/reportInvalidBlocks';

const logger = new Logger('UiKit');

export class UiInteractionBridge extends AppsEngineUiInteractionBridge {
	constructor(private readonly orch: IAppServerOrchestrator) {
		super();
	}

	protected async notifyUser(user: IUser, interaction: IUIKitInteraction, appId: string): Promise<void> {
		this.orch.debugLog(`The App ${appId} is sending an interaction to user.`);

		const app = this.orch.getManager()?.getOneById(appId);

		if (!app) {
			throw new Error('Invalid app provided');
		}

		if (isComposerInteraction(interaction)) {
			logger.warn({ msg: 'UiKit composer interaction dropped', reason: 'pushed without an interaction to answer', appId, userId: user.id });
			return;
		}

		if (reportInvalidInteractionBlocks(interaction, { where: 'ui interaction push', appId, userId: user.id })) {
			return;
		}

		if (!(await recordInteractionView(interaction, appId, user.id))) {
			return;
		}

		void api.broadcast('notify.uiInteraction', user.id, interaction as UiKit.ServerInteraction);
	}
}
