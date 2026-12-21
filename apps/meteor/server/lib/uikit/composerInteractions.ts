import { Logger } from '@rocket.chat/logger';
import { Messages } from '@rocket.chat/models';
import { isComposerInsertServerInteraction, isComposerQuoteServerInteraction } from '@rocket.chat/ui-kit';

import { canAccessRoomIdAsync } from '../authorization/canAccessRoom';

const logger = new Logger('UiKit');

type Source = {
	appId: string;
	userId?: string;
	/**
	 * The room and message of the interaction the app is answering. They come from the request body, which is not
	 * validated, so anything but a string counts as absent.
	 */
	rid?: unknown;
	mid?: unknown;
	/** Set when the interaction says which thread it came from, even if none (`{}`); left out when it cannot say. */
	thread?: { tmid?: unknown };
};

const isComposerType = (type: unknown): type is 'composer.insert' | 'composer.quote' =>
	type === 'composer.insert' || type === 'composer.quote';

const typeOf = (interaction: unknown): unknown =>
	typeof interaction === 'object' && interaction !== null && 'type' in interaction ? interaction.type : undefined;

/** Composer interactions only make sense as the direct answer to an interaction, which is what names the room. */
export const isComposerInteraction = (interaction: unknown): boolean => isComposerType(typeOf(interaction));

const asId = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined);

/**
 * Tells whether the answer an app gives to a user's interaction may reach that user. An answer that fills the
 * composer only applies to a room the user can access and interacted in, and to the thread they interacted in;
 * a quote only to a message of that room. Answers of any other kind are not this function's concern and pass.
 */
export const isComposerInteractionAllowed = async (interaction: unknown, { appId, userId, rid, mid, thread }: Source): Promise<boolean> => {
	const type = typeOf(interaction);

	if (!isComposerType(type)) {
		return true;
	}

	const drop = (reason: string) => {
		logger.warn({ msg: 'UiKit composer interaction dropped', reason, type, appId, userId });
		return false;
	};

	const quote = isComposerQuoteServerInteraction(interaction) ? interaction : undefined;
	const insert = isComposerInsertServerInteraction(interaction) ? interaction : undefined;
	const answer = quote ?? insert;

	if (!answer) {
		return drop('invalid payload');
	}

	if (!userId) {
		return drop('no user to receive it');
	}

	const interactionMid = asId(mid);
	const interactionRid =
		asId(rid) ?? (interactionMid ? (await Messages.findOneById(interactionMid, { projection: { rid: 1 } }))?.rid : undefined);

	if (!interactionRid || answer.rid !== interactionRid) {
		return drop('room does not match the interaction');
	}

	if (!(await canAccessRoomIdAsync(interactionRid, userId))) {
		return drop('user cannot access the room');
	}

	if (thread) {
		if (answer.tmid !== asId(thread.tmid)) {
			return drop('thread does not match the interaction');
		}
	} else if (answer.tmid !== undefined && (await Messages.findOneById(answer.tmid, { projection: { rid: 1 } }))?.rid !== interactionRid) {
		return drop('thread is not in the room of the interaction');
	}

	if (quote) {
		const quoted = await Messages.findOneById(quote.mid, { projection: { rid: 1 } });

		if (quoted?.rid !== interactionRid) {
			return drop('message is not in the room of the interaction');
		}
	}

	return true;
};
