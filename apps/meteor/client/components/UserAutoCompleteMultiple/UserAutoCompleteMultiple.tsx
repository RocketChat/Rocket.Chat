import { MultiSelectFiltered } from '@rocket.chat/fuselage-forms';
import { useDebouncedValue, useMergedRefs } from '@rocket.chat/fuselage-hooks';
import { isBareJid } from '@rocket.chat/tools';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { AllHTMLAttributes } from 'react';
import { memo, useState, useCallback, useMemo, forwardRef, useRef } from 'react';

import { usersQueryKeys } from '../../lib/queryKeys';
import AutocompleteOptions, { OptionsContext } from './UserAutoCompleteMultipleOptions';
import UserAvatarChip from './UserAvatarChip';

export type UserAutoCompleteMultipleProps = {
	onChange: (value: Array<string>) => void;
	value: Array<string> | undefined;
	placeholder?: string;
	federated?: boolean;
	exceptions?: string[];
	/** Allow selecting a not-yet-existing remote user by typing a bare XMPP JID (`user@remote.tld`). */
	xmpp?: boolean;
	error?: string;
	blurOnSelect?: boolean;
} & Omit<AllHTMLAttributes<HTMLInputElement>, 'is' | 'onChange' | 'value'>;

type UserAutoCompleteOptionType = {
	name: string;
	username: string;
	_federated?: boolean;
};

type UserAutoCompleteOptions = {
	[k: string]: UserAutoCompleteOptionType;
};

const matrixRegex = /^@[^:\s]+:\S+$/;

const UserAutoCompleteMultiple = forwardRef<HTMLInputElement, UserAutoCompleteMultipleProps>(
	({ onChange, value, placeholder, federated, xmpp, exceptions, blurOnSelect, ...props }, ref) => {
		const input = useRef<HTMLInputElement>(null);
		const mergedRef = useMergedRefs(ref, input);
		const [filter, setFilter] = useState('');
		const [selectedCache, setSelectedCache] = useState<UserAutoCompleteOptions>({});

		const debouncedFilter = useDebouncedValue(filter, 500);
		const getUsers = useEndpoint('GET', '/v1/users.autocomplete');

		const { data } = useQuery({
			queryKey: usersQueryKeys.userAutoComplete(debouncedFilter, { federated: federated ?? false, xmpp: xmpp ?? false }, exceptions),

			queryFn: async () => {
				const users = await getUsers({ selector: JSON.stringify({ term: debouncedFilter, ...(exceptions?.length && { exceptions }) }) });
				const options = users.items.map((item): [string, UserAutoCompleteOptionType] => [
					item.username,
					matrixRegex.test(item.username) ? { ...item, _federated: true } : item,
				]);

				// Add extra option if filter text matches `username:server`
				// Used to add federated users that do not exist yet
				if (federated && matrixRegex.test(debouncedFilter) && !options.some(([username]) => username === debouncedFilter)) {
					options.unshift([debouncedFilter, { name: debouncedFilter, username: debouncedFilter, _federated: true }]);
				}

				// Same for a not-yet-existing remote user addressed by a bare XMPP JID
				if (xmpp && isBareJid(debouncedFilter)) {
					options.unshift([debouncedFilter, { name: debouncedFilter, username: debouncedFilter, _federated: true }]);
				}

				return options;
			},

			placeholderData: keepPreviousData,
		});

		const options = useMemo(() => data || [], [data]);

		const onAddUser = useCallback(
			(username: string): void => {
				const user = options?.find(([val]) => val === username)?.[1];
				if (!user) {
					throw new Error('UserAutoCompleteMultiple - onAddSelected - failed to cache option');
				}
				setSelectedCache((selectedCache) => ({ ...selectedCache, [username]: user }));
			},
			[setSelectedCache, options],
		);

		const onRemoveUser = useCallback(
			(username: string): void =>
				setSelectedCache((selectedCache) => {
					const users = { ...selectedCache };
					delete users[username];
					return users;
				}),
			[setSelectedCache],
		);

		const handleOnChange = useCallback(
			(usernames: string[]) => {
				onChange(usernames);
				const newAddedUsername = usernames.filter((username) => !value?.includes(username))[0];
				const removedUsername = value?.filter((username) => !usernames.includes(username))[0];
				setFilter('');
				if (newAddedUsername) {
					onAddUser(newAddedUsername);
					if (blurOnSelect) input.current?.blur();
				}
				if (removedUsername) {
					onRemoveUser(removedUsername);
				}
			},
			[onChange, setFilter, onAddUser, onRemoveUser, value, blurOnSelect],
		);

		return (
			<OptionsContext.Provider value={{ options }}>
				<MultiSelectFiltered
					{...props}
					ref={mergedRef}
					onKeyDownCapture={(event) => {
						if (event.key !== 'Enter' || event.target !== input.current) return;
						const query = filter.toLowerCase();
						if (
							debouncedFilter === filter &&
							options.some(([, { name, username }]) => name?.toLowerCase().includes(query) || username.toLowerCase().includes(query))
						)
							return;
						event.preventDefault();
						event.stopPropagation();
					}}
					placeholder={placeholder}
					value={value}
					onChange={handleOnChange}
					filter={filter}
					setFilter={setFilter}
					renderSelected={({ value: username, onMouseDown, onClick }) => {
						const currentCachedOption = selectedCache[username] || {};

						return (
							<UserAvatarChip
								key={username}
								federated={currentCachedOption._federated}
								title={username}
								name={currentCachedOption.name}
								username={currentCachedOption.username || username}
								onMouseDown={onMouseDown}
								onClick={onClick}
							/>
						);
					}}
					renderOptions={AutocompleteOptions}
					options={options
						.concat(Object.entries(selectedCache))
						.map(([, { name, username }]) => [username, name ? `${name} ${username}` : username])}
				/>
			</OptionsContext.Provider>
		);
	},
);

UserAutoCompleteMultiple.displayName = 'UserAutoCompleteMultiple';

export default memo(UserAutoCompleteMultiple);
