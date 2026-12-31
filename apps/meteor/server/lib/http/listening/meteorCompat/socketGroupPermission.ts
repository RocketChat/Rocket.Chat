/**
 * Runs `changeGroup`, and only logs when the user may not change the socket file's group. Kept to match Meteor's
 * webapp.
 */
export const skipGroupChangeWhenDenied = (groupName: string, changeGroup: () => void): void => {
	try {
		changeGroup();
	} catch (error) {
		const { code } = error as NodeJS.ErrnoException;
		if (code !== 'EPERM' && code !== 'EACCES') {
			throw error;
		}
		console.error(`Skipping UNIX_SOCKET_GROUP change for "${groupName}" because current user lacks permission.`);
	}
};
