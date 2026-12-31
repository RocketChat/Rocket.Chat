import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const gidOfGroupEntry = (entry: string | undefined): number | undefined => {
	const gid = entry?.trim().split(':')[2]?.trim();
	if (gid === undefined || !/^\d+$/.test(gid)) {
		return undefined;
	}
	const numericGid = Number(gid);
	return Number.isSafeInteger(numericGid) && numericGid <= 0xffffffff ? numericGid : undefined;
};

/**
 * The id of the group `name` in the contents of a group file (`name:password:gid:members` lines).
 */
export const groupIdFromGroupFile = (contents: string, name: string): number | undefined =>
	gidOfGroupEntry(
		contents
			.trim()
			.split('\n')
			.find((line) => line.startsWith(`${name}:`)),
	);

const groupIdFromEtcGroup = (name: string): number | undefined => {
	try {
		return groupIdFromGroupFile(fs.readFileSync('/etc/group', 'utf8'), name);
	} catch {
		return undefined;
	}
};

// covers groups that live outside /etc/group, such as LDAP's, and a numeric group id
const groupIdFromGetent = (name: string): number | undefined => {
	try {
		return gidOfGroupEntry(execFileSync('getent', ['group', name], { encoding: 'utf8' }) || undefined);
	} catch {
		return undefined;
	}
};

/**
 * The id of the group `name`, which Node cannot look up by itself.
 */
export const findGroupId = (name: string): number | undefined => groupIdFromEtcGroup(name) ?? groupIdFromGetent(name);
