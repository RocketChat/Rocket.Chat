import { AutoComplete, Option } from '@rocket.chat/fuselage';
import { ITEM_MEDIA_SIZE, RoomAvatar } from '@rocket.chat/ui-avatar';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';
import type { ComponentProps } from 'react';
import { memo, useMemo, useState } from 'react';

import RoomAvatarLabel from '../../../../components/RoomAvatarLabel';

export type TeamAutocompleteProps = Omit<ComponentProps<typeof AutoComplete>, 'filter'>;

const TeamAutocomplete = ({ value, onChange, ...props }: TeamAutocompleteProps) => {
	const [filter, setFilter] = useState('');

	const teamsAutoCompleteEndpoint = useEndpoint('GET', '/v1/teams.autocomplete');
	const { data, isSuccess } = useQuery({
		queryKey: ['teamsAutoComplete', filter],
		queryFn: async () => teamsAutoCompleteEndpoint({ name: filter }),
	});

	const options = useMemo(
		() =>
			isSuccess
				? data?.teams.map(({ name, teamId, _id, avatarETag, t }) => ({
						value: teamId as string,
						label: { name, avatarETag, type: t, _id },
					}))
				: [],
		[data, isSuccess],
	);

	return (
		<AutoComplete
			{...props}
			value={value}
			onChange={onChange}
			filter={filter}
			setFilter={setFilter}
			renderSelected={({ selected: { label: room } }) => <RoomAvatarLabel room={room}>{room.name}</RoomAvatarLabel>}
			renderItem={({ value, label: room, ...props }) => (
				<Option key={value} {...props} label={room.name} avatar={<RoomAvatar size={ITEM_MEDIA_SIZE.condensed} room={room} />} />
			)}
			options={options}
		/>
	);
};

export default memo(TeamAutocomplete);
