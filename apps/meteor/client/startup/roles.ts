import type { IRole } from '@rocket.chat/core-typings';

import { onLoggedIn } from '../lib/loggedIn';
import { rejectWithErrorBody } from '../lib/rejectWithErrorBody';
import { sdk } from '../lib/SDKClient';
import { useUserIdStore } from '../lib/user';
import { Roles } from '../stores';

onLoggedIn(async () => {
	// the endpoint projects _updatedAt away; stamp the sync time locally
	const { roles } = await sdk.rest.get('/v1/roles.list').catch(rejectWithErrorBody);
	// if a role is checked before this collection is populated, it will return undefined
	const _updatedAt = new Date();
	Roles.state.replaceAll(roles.map((role) => ({ ...role, _updatedAt })));
});

type ClientAction = 'inserted' | 'updated' | 'removed' | 'changed';

const events: Record<string, ((role: IRole & { type?: ClientAction }) => void) | undefined> = {
	changed: (role) => {
		delete role.type;
		Roles.state.store(role);
	},
	removed: (role) => {
		Roles.state.delete(role._id);
	},
};

const subscribeToRolesStream = () => {
	sdk.stream('roles', ['roles'], (role) => {
		events[role.type]?.(role);
	});
};

if (useUserIdStore.getState()) {
	subscribeToRolesStream();
} else {
	const unsubscribe = useUserIdStore.subscribe((uid) => {
		if (!uid) return;
		unsubscribe();
		subscribeToRolesStream();
	});
}
