import { Item, ItemContent, ItemGroupHeader, ItemGroupTitle, ItemTitle, Skeleton } from '@rocket.chat/fuselage';
import { Random } from '@rocket.chat/random';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import type { ForwardedRef, ReactNode } from 'react';
import { forwardRef, useId, useImperativeHandle } from 'react';
import { useTranslation } from 'react-i18next';

import { getActiveDescendantOptionProps } from '../../../hooks/getActiveDescendantOptionProps';
import { useChat } from '../contexts/ChatContext';
import type { ComposerBoxPopupProps } from './ComposerBoxPopup';
import ComposerPopupFrame from './layout/ComposerPopupFrame';
import ComposerPopupPreviewOptions from './layout/ComposerPopupPreviewOptions';

type ComposerBoxPopupPreviewItem = { _id: string; type: 'image' | 'video' | 'audio' | 'text' | 'other'; value: string; sort?: number };

const scrollIntoViewNearest = (element: HTMLElement | null) => element?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

export type ComposerBoxPopupPreviewProps = ComposerBoxPopupProps<ComposerBoxPopupPreviewItem> & {
	title?: ReactNode;
	rid: string;
	tmid?: string;
	suspended: boolean;
};

const ComposerBoxPopupPreview = forwardRef(function ComposerBoxPopupPreview(
	{ focused, focusVisible = false, listboxId, items, title, rid, tmid, select, hover, suspended }: ComposerBoxPopupPreviewProps,
	ref: ForwardedRef<
		| {
				getFilter?: () => unknown;
				select?: (s: ComposerBoxPopupPreviewItem) => void;
		  }
		| undefined
	>,
) {
	const { t } = useTranslation();
	const id = useId();
	const chat = useChat();
	const executeSlashCommandPreviewEndpoint = useEndpoint('POST', '/v1/commands.preview');

	useImperativeHandle(
		ref,
		() => ({
			getFilter: () => {
				const value = chat?.composer?.substring(0, chat?.composer?.selection.start);
				if (!value) {
					throw new Error('No value');
				}
				const matches = value.match(/(\/[\w\d\S]+ )([^]*)$/);

				if (!matches) {
					throw new Error('No matches');
				}

				const cmd = matches[1].replace('/', '').trim().toLowerCase();

				const params = matches[2];
				return { cmd, params, msg: { rid, tmid } };
			},
			...(!suspended && {
				select: (item) => {
					const value = chat?.composer?.substring(0, chat?.composer?.selection.start);
					if (!value) {
						throw new Error('No value');
					}
					const matches = value.match(/(\/[\w\d\S]+ )([^]*)$/);

					if (!matches) {
						throw new Error('No matches');
					}

					const cmd = matches[1].replace('/', '').trim().toLowerCase();

					const params = matches[2];
					void executeSlashCommandPreviewEndpoint({
						command: cmd,
						params,
						roomId: rid,
						...(tmid && { tmid }),
						triggerId: Random.id(),
						previewItem: { id: item._id, type: item.type, value: item.value },
					});
					chat?.composer?.setText('');
				},
			}),
		}),
		[chat?.composer, executeSlashCommandPreviewEndpoint, rid, tmid, suspended],
	);

	const itemsFlat = items
		.flatMap((item) => {
			if (item.isSuccess) {
				return item.data;
			}
			return [];
		})
		.sort((a, b) => (('sort' in a && a.sort) || 0) - (('sort' in b && b.sort) || 0));

	const isLoading = items.some((item) => item.isLoading && item.fetchStatus !== 'idle');

	if (suspended) {
		return null;
	}

	return (
		<ComposerPopupFrame>
			{title && (
				<ItemGroupHeader inset='md' tinted>
					<ItemGroupTitle id={id}>{title}</ItemGroupTitle>
				</ItemGroupHeader>
			)}
			<ComposerPopupPreviewOptions
				id={listboxId && `${listboxId}-preview`}
				role='listbox'
				aria-labelledby={title ? id : undefined}
				aria-label={title ? undefined : t('Preview')}
				aria-busy={isLoading}
			>
				{isLoading &&
					Array(5)
						.fill(5)
						.map((_, index) => <Skeleton variant='rect' height='100px' width='120px' key={index} />)}

				{!isLoading &&
					itemsFlat.map((item) => (
						<Item
							key={item._id}
							id={`popup-item-${item._id}`}
							ref={item === focused ? scrollIntoViewNearest : undefined}
							role='option'
							{...getActiveDescendantOptionProps(item === focused, focusVisible, () => hover?.(item))}
							onClick={() => select(item)}
							selected={item === focused}
						>
							{item.type === 'image' && <img src={item.value} alt={item._id} />}
							{item.type === 'audio' && (
								<audio controls>
									<track kind='captions' />
									<source src={item.value} />
									Your browser does not support the audio element.
								</audio>
							)}
							{item.type === 'video' && (
								<video controls className='inline-video'>
									<track kind='captions' />
									<source src={item.value} />
									Your browser does not support the video element.
								</video>
							)}
							{item.type === 'text' && (
								<ItemContent>
									<ItemTitle>{item.value}</ItemTitle>
								</ItemContent>
							)}
							{item.type === 'other' && <code>{item.value}</code>}
						</Item>
					))}
			</ComposerPopupPreviewOptions>
		</ComposerPopupFrame>
	);
});

export default ComposerBoxPopupPreview;
