import { States, StatesAction, StatesActions, StatesIcon, StatesSubtitle, StatesTitle } from '@rocket.chat/fuselage';
import { GenericNoResults, GenericTable, GenericTableBody, GenericTableLoadingTable } from '@rocket.chat/ui-client';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import RemoteSearchForm from './RemoteSearchForm';
import RemoteUsersTable from './RemoteUsersTable';
import { getErrorMessage } from '../../../../../lib/errorHandling';
import { useMessageRemoteUser } from '../hooks/useMessageRemoteUser';
import AddressBar from '../layout/AddressBar';

/** Search another server's user directory with the fields its search form offers, and message who it finds (fmn-spiral-6 remote-rooms R6, R8) */
const RemotePeopleView = () => {
	const { t } = useTranslation();
	const [serverAddress, setServerAddress] = useState('');
	const [server, setServer] = useState<string>();
	const [values, setValues] = useState<Record<string, string>>({});
	const { message, messaging } = useMessageRemoteUser();

	const getSearchForm = useEndpoint('GET', '/v1/xmpp/users.searchForm');
	const searchUsers = useEndpoint('POST', '/v1/xmpp/users.search');

	const form = useQuery({
		queryKey: ['directory', 'remote-user-search-form', server],
		queryFn: () => getSearchForm({ server: server as string }),
		enabled: !!server,
		retry: false,
		refetchOnWindowFocus: false,
	});
	const search = useMutation({ mutationFn: searchUsers });

	/** Choosing the server already shown asks it for its form again, since the form may have changed */
	const chooseServer = (address: string) => {
		if (address === server) {
			void form.refetch();
		}
		setServer(address);
		setValues({});
		search.reset();
	};

	const errorState = (error: unknown, onRetry: () => void) => (
		<States>
			<StatesIcon name='warning' variation='danger' />
			<StatesTitle>{t('Something_went_wrong')}</StatesTitle>
			<StatesSubtitle>{getErrorMessage(error, t('Something_went_wrong'))}</StatesSubtitle>
			<StatesActions>
				<StatesAction onClick={onRetry}>{t('Retry')}</StatesAction>
			</StatesActions>
		</States>
	);

	return (
		<>
			<AddressBar
				label={t('Remote_server')}
				placeholder={t('Remote_server_placeholder')}
				value={serverAddress}
				onChange={setServerAddress}
				submitLabel={t('Remote_users_open_directory')}
				onSubmit={chooseServer}
				loading={form.isFetching}
			/>
			{!server && (
				<GenericNoResults icon='team' title={t('Remote_users_search_title')} description={t('Remote_users_search_description')} />
			)}
			{server && form.isLoading && (
				<GenericTable aria-busy>
					<GenericTableBody>
						<GenericTableLoadingTable headerCells={2} />
					</GenericTableBody>
				</GenericTable>
			)}
			{server && form.isError && errorState(form.error, () => form.refetch())}
			{form.data && (
				<RemoteSearchForm
					form={form.data}
					values={values}
					onChange={setValues}
					searching={search.isPending}
					onSubmit={() => search.mutate({ server: form.data.service, fields: values })}
				/>
			)}
			{search.isError && errorState(search.error, () => form.data && search.mutate({ server: form.data.service, fields: values }))}
			{search.data && <RemoteUsersTable results={search.data} messaging={messaging} onMessage={message} />}
		</>
	);
};

export default RemotePeopleView;
