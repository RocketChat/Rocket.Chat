import { Bubble } from '@rocket.chat/fuselage';
import type { Ref } from 'react';
import { forwardRef } from 'react';

import { useFormatDate } from '../../../hooks/useFormatDate';
import type { BubbleDateStore } from './bubbleDateStore';
import { useBubbleDate } from './bubbleDateStore';
import BubbleDateFrame from './layout/BubbleDateFrame';

type BubbleDateProps = {
	store: BubbleDateStore;
};

export const BubbleDate = forwardRef(function BubbleDate({ store }: BubbleDateProps, ref: Ref<HTMLElement>) {
	const formatDate = useFormatDate();
	const { date, show, style } = useBubbleDate(store);

	return (
		<BubbleDateFrame ref={ref} visible={show} style={style}>
			{date && (
				<Bubble small secondary>
					{formatDate(date)}
				</Bubble>
			)}
		</BubbleDateFrame>
	);
});
