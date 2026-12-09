import type { IMessage, IRoom } from '@rocket.chat/core-typings';
import { AnimatedVisibility, Box, Icon, PositionAnimated, Tooltip } from '@rocket.chat/fuselage';
import { useEndpoint, useUserId } from '@rocket.chat/ui-contexts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ReadCountTooltip } from './ReadCountTooltip';
import { useRoom } from '../../views/room/contexts/RoomContext';

type ReadCountBadgeProps = {
	messageId: IMessage['_id'];
	roomId: IRoom['_id'];
	senderId: IMessage['u']['_id'];
	isTemp?: IMessage['temp'];
};

export const ReadCountBadge = ({ messageId, roomId, senderId, isTemp }: ReadCountBadgeProps): ReactElement | null => {
	const uid = useUserId();
	const room = useRoom();
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const [isTooltipOpen, setIsTooltipOpen] = useState(false);
	const ref = useRef<HTMLDivElement>(null);
	const hideTooltipTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

	const cancelScheduledTooltipClose = useCallback((): void => {
		if (hideTooltipTimerRef.current !== undefined) {
			clearTimeout(hideTooltipTimerRef.current);
			hideTooltipTimerRef.current = undefined;
		}
	}, []);

	const scheduleTooltipClose = useCallback((): void => {
		cancelScheduledTooltipClose();
		hideTooltipTimerRef.current = setTimeout(() => {
			setIsTooltipOpen(false);
			hideTooltipTimerRef.current = undefined;
		}, 400);
	}, [cancelScheduledTooltipClose]);

	const getMessageReadCount = useEndpoint('GET', '/v1/chat.getMessageReadCount');
	const getMessageReaders = useEndpoint('GET', '/v1/chat.getMessageReaders');

	const queryKey = ['read-count', roomId, messageId] as const;
	const readersQueryKey = ['message-readers', roomId, messageId] as const;
	const shouldFetch = Boolean(!isTemp && uid && uid === senderId && room.t !== 'd');

	const { data } = useQuery({
		queryKey,
		queryFn: () => getMessageReadCount({ messageId }),
		staleTime: 15_000,
		enabled: shouldFetch,
	});

	const { data: readersData } = useQuery({
		queryKey: readersQueryKey,
		queryFn: () => getMessageReaders({ messageId, limit: 50 }),
		staleTime: 15_000,
		enabled: shouldFetch && isTooltipOpen,
	});

	useEffect(() => {
		const handler = (event: Event): void => {
			const { detail } = event as CustomEvent<{ rid?: string }>;
			if (!detail?.rid || detail.rid !== roomId) {
				return;
			}

			void queryClient.invalidateQueries({ queryKey: ['read-count', roomId, messageId] });
			void queryClient.invalidateQueries({ queryKey: ['message-readers', roomId, messageId] });
		};

		window.addEventListener('read-counts-changed', handler);
		return () => {
			window.removeEventListener('read-counts-changed', handler);
		};
	}, [messageId, queryClient, roomId]);

	useEffect(
		() => () => {
			cancelScheduledTooltipClose();
		},
		[cancelScheduledTooltipClose],
	);

	const readCount = data?.readCount ?? 0;

	if (!shouldFetch || readCount <= 0) {
		return null;
	}

	return (
		<>
			<Box
				ref={ref}
				display='inline-flex'
				alignItems='center'
				height={20}
				width='max-content'
				maxWidth='100%'
				flexShrink={0}
				gap={4}
				fontSize='x12'
				color='hint'
				aria-label={`${t('Read_by')} ${readCount}`}
				title=''
				onMouseEnter={(e): void => {
					e.stopPropagation();
					e.preventDefault();

					cancelScheduledTooltipClose();
					setIsTooltipOpen(true);
				}}
				onMouseLeave={scheduleTooltipClose}
			>
				<Icon name='eye' size='x12' />
				{readCount}
			</Box>
			{isTooltipOpen && readersData && readersData.readers.length > 0 && ref.current && (
				<PositionAnimated visible={AnimatedVisibility.UNHIDING} anchor={ref} placement='top-middle' margin={8}>
					<Box data-rc-portal-tooltip display='inline-block' maxWidth='100%' style={{ pointerEvents: 'auto' }}>
						<Tooltip role='tooltip'>
							<ReadCountTooltip
								readers={readersData.readers}
								onTooltipMouseEnter={cancelScheduledTooltipClose}
								onTooltipMouseLeave={scheduleTooltipClose}
							/>
						</Tooltip>
					</Box>
				</PositionAnimated>
			)}
		</>
	);
};
