import { useAbsoluteUrl, useEndpoint } from '@rocket.chat/ui-contexts';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppAvatar } from '../AppAvatar';
import { useSDK } from './sdk';
import { useTheme } from './theme';

type Suggestion = { key: string; label: string; sublabel?: string; avatar?: string; insert: string };

const TRIGGER = /(^|\s)([@#])([^\s@#]*)$/;

const complete = (draft: string, insert: string) => draft.replace(TRIGGER, (_, lead: string) => `${lead}${insert} `);

type Props = { draft: string; onSelect: (draft: string) => void };

export function MentionAutocomplete({ draft, onSelect }: Props) {
	const theme = useTheme();
	const getUsers = useEndpoint('GET', '/v1/users.autocomplete');
	const getSpotlight = useEndpoint('GET', '/v1/spotlight');
	const absoluteUrl = useAbsoluteUrl();
	const { uid, token } = useSDK();
	const headers = useMemo(() => ({ 'X-User-Id': uid, 'X-Auth-Token': token }), [uid, token]);
	const [items, setItems] = useState<Suggestion[]>([]);
	const match = TRIGGER.exec(draft);
	const symbol = match?.[2];
	const query = match?.[3] ?? '';

	useEffect(() => {
		if (!symbol || !query) {
			setItems([]);
			return;
		}
		let live = true;
		const load = async (): Promise<Suggestion[]> => {
			if (symbol === '@') {
				const { items: users } = await getUsers({ selector: JSON.stringify({ term: query }) });
				return users.map((u) => ({
					key: u._id,
					label: u.name ?? u.username,
					sublabel: `@${u.username}`,
					avatar: absoluteUrl(`/avatar/${encodeURIComponent(u.username)}`),
					insert: `@${u.username}`,
				}));
			}
			const { rooms } = await getSpotlight({ query: `#${query}` });
			return rooms.map((r) => ({ key: r._id, label: `#${r.name}`, insert: `#${r.name}` }));
		};
		void load()
			.then((found) => live && setItems(found))
			.catch(() => live && setItems([]));
		return () => {
			live = false;
		};
	}, [getUsers, getSpotlight, absoluteUrl, symbol, query]);

	if (!items.length) return null;

	return (
		<View style={[styles.list, { borderColor: theme.stroke.light, backgroundColor: theme.surface.light }]}>
			{items.map((item) => (
				<Pressable key={item.key} style={styles.row} onPress={() => onSelect(complete(draft, item.insert))}>
					{item.avatar && <AppAvatar url={item.avatar} size='x24' rounded headers={headers} />}
					<Text style={[styles.label, { color: theme.font.default }]} numberOfLines={1}>
						{item.label}
					</Text>
					{item.sublabel && <Text style={[styles.sublabel, { color: theme.font.secondaryInfo }]}>{item.sublabel}</Text>}
				</Pressable>
			))}
		</View>
	);
}

const styles = StyleSheet.create({
	list: { borderWidth: 1, borderRadius: 4, maxHeight: 200, overflow: 'hidden' },
	row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
	label: { fontSize: 14, fontWeight: '600', flexShrink: 1 },
	sublabel: { fontSize: 12 },
});
