import { callbacks } from '../../lib/callbacks';
import { notifyAuthorOnReaction } from '../../lib/notifications/reaction/notifyAuthorOnReaction';
import { settings } from '../../settings';

settings.watch<boolean>('Reaction_Notifications_Enabled', (enabled) => {
	if (!enabled) {
		return callbacks.remove('afterSetReaction', 'notifyAuthorOnReaction');
	}

	callbacks.add('afterSetReaction', notifyAuthorOnReaction, callbacks.priority.LOW, 'notifyAuthorOnReaction');
});
