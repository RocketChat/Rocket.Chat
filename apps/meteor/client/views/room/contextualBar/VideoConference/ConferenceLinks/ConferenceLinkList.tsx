import { Button, ButtonGroup, ItemGroup } from '@rocket.chat/fuselage';
import {
	ContextualbarContent,
	ContextualbarEmptyContent,
	ContextualbarFooter,
	ContextualbarSkeletonContent,
	CustomScrollbars,
} from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import ListViewport from '../../../../../components/ListViewport';
import { useItemListNavigation } from '../../../../../hooks/useItemListNavigation';
import { getErrorMessage } from '../../../../../lib/errorHandling';
import type { ConferenceLink } from './ConferenceLink';
import ConferenceLinkListItem from './ConferenceLinkListItem';
import type { ConferenceLinkListItemProps } from './ConferenceLinkListItem';

export type ConferenceLinkListProps = {
	links: readonly ConferenceLink[];
	loading: boolean;
	error?: Error;
	/** Whether the user may edit and delete the links. */
	canManage: boolean;
	/** Whether the user may create a link now. */
	canCreate: boolean;
	onCreate: () => void;
} & Pick<ConferenceLinkListItemProps, 'onOpen' | 'onCopy' | 'onEdit' | 'onDelete'>;

const ConferenceLinkList = ({ links, loading, error, canManage, canCreate, onCreate, ...itemActions }: ConferenceLinkListProps) => {
	const { t } = useTranslation();
	const listRef = useItemListNavigation();

	return (
		<>
			<ContextualbarContent flush>
				{loading && <ContextualbarSkeletonContent />}
				{error && links.length === 0 && (
					<ContextualbarEmptyContent
						icon='circle-exclamation'
						iconVariation='danger'
						title={t('Something_went_wrong')}
						subtitle={getErrorMessage(error)}
					/>
				)}
				{!loading && !error && links.length === 0 && (
					<ContextualbarEmptyContent icon='link' title={t('No_conference_links')} subtitle={t('No_conference_links_description')} />
				)}
				{links.length > 0 && (
					<ListViewport>
						<CustomScrollbars>
							<ItemGroup is='ul' ref={listRef} aria-label={t('Conference_links')}>
								{links.map((link) => (
									<ConferenceLinkListItem key={link._id} link={link} canManage={canManage} {...itemActions} />
								))}
							</ItemGroup>
						</CustomScrollbars>
					</ListViewport>
				)}
			</ContextualbarContent>
			{canCreate && (
				<ContextualbarFooter>
					<ButtonGroup stretch>
						<Button variant='primary' icon='plus' onClick={onCreate}>
							{t('Create_link')}
						</Button>
					</ButtonGroup>
				</ContextualbarFooter>
			)}
		</>
	);
};

export default ConferenceLinkList;
