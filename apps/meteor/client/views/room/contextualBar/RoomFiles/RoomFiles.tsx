import type { IRoom, IUpload, IUploadWithUser } from '@rocket.chat/core-typings';
import type { SelectOption } from '@rocket.chat/fuselage';
import { Select } from '@rocket.chat/fuselage';
import {
	VirtualizedScrollbars,
	ContextualbarHeader,
	ContextualbarIcon,
	ContextualbarTitle,
	ContextualbarClose,
	ContextualbarContent,
	ContextualbarEmptyContent,
	ContextualbarSkeletonContent,
	ContextualbarSection,
	ContextualbarDialog,
} from '@rocket.chat/ui-client';
import type { ChangeEvent } from 'react';
import { useId, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Virtuoso } from 'react-virtuoso';

import { FilterBar, FilterBarFilters, FilterBarSearch } from '../../../../components/FilterBar';
import ListViewport from '../../../../components/ListViewport';
import ResultsLiveRegion from '../../../../components/ResultsLiveRegion';
import { getErrorMessage } from '../../../../lib/errorHandling';
import FileItem from './components/FileItem';
import RoomFileItemWrapper from './RoomFileItemWrapper';
import RoomFilesListWrapper from './RoomFilesListWrapper';

export type RoomFilesProps = {
	rid: IRoom['_id'];
	isPending: boolean;
	error?: Error | null;
	isSuccess: boolean;
	type: string;
	text: string;
	filesItems: IUploadWithUser[];
	loadMoreItems: () => void;
	setType: (value: any) => void;
	setText: (e: ChangeEvent<HTMLInputElement>) => void;
	total: number;
	onClickClose: () => void;
	onClickDelete: (id: IUpload['_id']) => void;
};

const RoomFiles = ({
	rid,
	isPending,
	error,
	isSuccess,
	type,
	text,
	filesItems = [],
	loadMoreItems,
	setType,
	setText,
	total,
	onClickClose,
	onClickDelete,
}: RoomFilesProps) => {
	const { t } = useTranslation();
	const filesListId = useId();

	const options: SelectOption[] = useMemo(
		() => [
			['all', t('All')],
			['image', t('Images')],
			['video', t('Videos')],
			['audio', t('Audios')],
			['text', t('Texts')],
			['application', t('Files')],
		],
		[t],
	);

	return (
		<ContextualbarDialog>
			<ContextualbarHeader>
				<ContextualbarIcon name='attachment' />
				<ContextualbarTitle>{t('Files')}</ContextualbarTitle>
				{onClickClose && <ContextualbarClose onClick={onClickClose} />}
			</ContextualbarHeader>
			<ContextualbarSection>
				<FilterBar compact>
					<FilterBarSearch
						data-qa-files-search
						placeholder={t('Search_Files')}
						aria-label={t('Search_Files')}
						aria-controls={isSuccess ? filesListId : undefined}
						value={text}
						onChange={setText}
					/>
					<FilterBarFilters>
						<Select aria-label={t('File_Type')} onChange={setType} value={type} options={options} />
					</FilterBarFilters>
				</FilterBar>
			</ContextualbarSection>
			<ContextualbarContent flush>
				<ResultsLiveRegion shouldAnnounce={isSuccess} itemCount={total} />
				{isPending && <ContextualbarSkeletonContent />}
				{error && (
					<ContextualbarEmptyContent
						icon='circle-exclamation'
						iconVariation='danger'
						title={t('Something_went_wrong')}
						subtitle={getErrorMessage(error, t('Something_went_wrong'))}
					/>
				)}
				{isSuccess && (
					<ListViewport id={filesListId}>
						{filesItems.length === 0 && <ContextualbarEmptyContent title={t('No_files_found')} />}
						{filesItems.length > 0 && (
							<VirtualizedScrollbars>
								<Virtuoso
									style={{
										height: '100%',
										width: '100%',
									}}
									totalCount={filesItems.length}
									endReached={loadMoreItems}
									overscan={100}
									data={filesItems}
									itemContent={(_, data) => <FileItem rid={rid} fileData={data} onClickDelete={onClickDelete} />}
									components={{
										List: RoomFilesListWrapper,
										Item: RoomFileItemWrapper,
									}}
								/>
							</VirtualizedScrollbars>
						)}
					</ListViewport>
				)}
			</ContextualbarContent>
		</ContextualbarDialog>
	);
};

export default RoomFiles;
