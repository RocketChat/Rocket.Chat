import { useE2EESearchMessageAuthor } from '@rocket.chat/ui-contexts';

import { getSearchHitAuthor } from '../../../../../lib/e2eeSearch/searchHitAuthor';
import { useLocalSearchHitActions } from '../hooks/useLocalSearchHitActions';
import LocalMessageSearchHit from './LocalMessageSearchHit';
import type { LocalMessageSearchHitProps } from './LocalMessageSearchHit';

export type LocalMessageSearchHitWithDataProps = Pick<LocalMessageSearchHitProps, 'hit' | 'showUserAvatar'>;

/** A hit of the local index, with the author that the client already has and the action that opens the message. */
const LocalMessageSearchHitWithData = ({ hit, showUserAvatar }: LocalMessageSearchHitWithDataProps) => {
	const loadedAuthor = useE2EESearchMessageAuthor(hit.id);
	const { openHit } = useLocalSearchHitActions();

	return (
		<LocalMessageSearchHit
			hit={hit}
			author={getSearchHitAuthor(hit, loadedAuthor && { u: loadedAuthor })}
			showUserAvatar={showUserAvatar}
			onOpen={() => openHit(hit)}
		/>
	);
};

export default LocalMessageSearchHitWithData;
