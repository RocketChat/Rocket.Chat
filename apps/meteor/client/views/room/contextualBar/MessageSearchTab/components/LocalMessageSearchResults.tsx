import { Button, MessageDivider } from '@rocket.chat/fuselage';
import { useMergedRefs, useStableCallback } from '@rocket.chat/fuselage-hooks';
import { isSameDay } from 'date-fns/isSameDay';
import { useEffect, useRef, useState } from 'react';
import type { UIEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { useFormatDate } from '../../../../../hooks/useFormatDate';
import { useMessageRowListNavigation } from '../../../../../hooks/useMessageRowListNavigation';
import type { SearchListHit } from '../../../../../lib/e2eeSearch/serverSearchHits';
import { LocalSearchResultList } from '../layout/LocalSearchResultList';
import LocalSearchResultListFooter from '../layout/LocalSearchResultListFooter';
import LocalSearchResultListItem from '../layout/LocalSearchResultListItem';
import LocalMessageSearchHitWithData from './LocalMessageSearchHitWithData';

type LocalMessageSearchResultsProps = {
	id: string;
	hits: SearchListHit[];
	showUserAvatar: boolean;
	/** Called when the user scrolls to the end of the list, or when the list does not fill its space: more hits may exist. */
	onEndReached?: () => void;
	/** True while the next page loads, so the load-more button keeps its place and its focus. */
	loadingMore?: boolean;
};

/** How close to the end of the list, in pixels, the next hits start to load. */
const END_REACHED_THRESHOLD = 200;

const isAtEnd = (element: HTMLElement) => element.scrollTop + element.clientHeight >= element.scrollHeight - END_REACHED_THRESHOLD;

const LocalMessageSearchResults = ({ id, hits, showUserAvatar, onEndReached, loadingMore = false }: LocalMessageSearchResultsProps) => {
	const { t } = useTranslation();
	const formatDate = useFormatDate();
	const listRef = useRef<HTMLElement>(null);
	const navigationRef = useMessageRowListNavigation();
	const ref = useMergedRefs(listRef, navigationRef);

	const canLoadMore = !!onEndReached;
	const loadMore = useStableCallback(() => onEndReached?.());
	/** The hit count at the last load that the list started by itself. */
	const autoLoadedAt = useRef<number | undefined>(undefined);
	/** The hit count at which the list stopped loading by itself: the user loads more with a button. */
	const [stalledAt, setStalledAt] = useState<number>();

	// A page that does not fill the panel cannot scroll, so the next one loads at once. A larger panel can also leave
	// nothing to scroll, so a change of the list size checks again. A page that added no hit loads no other one.
	useEffect(() => {
		const list = listRef.current;
		if (!canLoadMore || !list) return;

		const loadIfAtEnd = () => {
			if (!isAtEnd(list)) return;
			// The last load added no hit, as when the server page held only encrypted messages: more can still exist.
			if (autoLoadedAt.current === hits.length) {
				setStalledAt(hits.length);
				return;
			}
			autoLoadedAt.current = hits.length;
			loadMore();
		};
		loadIfAtEnd();

		const sizeOf = () => `${list.clientWidth}x${list.clientHeight}`;
		let size = sizeOf();
		const observer = new ResizeObserver(() => {
			if (sizeOf() === size) return;
			size = sizeOf();
			loadIfAtEnd();
		});
		observer.observe(list);
		return () => observer.disconnect();
	}, [hits.length, canLoadMore, loadMore]);

	const handleScroll = (event: UIEvent<HTMLElement>) => {
		if (onEndReached && isAtEnd(event.currentTarget)) onEndReached();
	};

	return (
		<>
			<LocalSearchResultList id={id} ref={ref} onScroll={handleScroll}>
				{hits.map((hit, index) => {
					// The date format can hold a time, so the divider compares calendar days, not the formatted text.
					const newDay = index === 0 || !isSameDay(hit.ts, hits[index - 1].ts);
					return (
						<LocalSearchResultListItem key={hit.id}>
							{newDay && <MessageDivider>{formatDate(hit.ts)}</MessageDivider>}
							<LocalMessageSearchHitWithData hit={hit} showUserAvatar={showUserAvatar} />
						</LocalSearchResultListItem>
					);
				})}
			</LocalSearchResultList>
			{stalledAt === hits.length && (onEndReached || loadingMore) && (
				<LocalSearchResultListFooter>
					{/* Not disabled while a page loads: a browser takes the focus away from a disabled button. */}
					<Button size='small' variant='secondary' onClick={onEndReached}>
						{t('Load_more')}
					</Button>
				</LocalSearchResultListFooter>
			)}
		</>
	);
};

export default LocalMessageSearchResults;
