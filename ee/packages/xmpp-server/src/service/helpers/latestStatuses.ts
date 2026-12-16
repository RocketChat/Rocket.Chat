import type { UserStatus } from '@rocket.chat/core-typings';

/**
 * The status each local user last showed, as their status changes are heard, so that presence
 * built from a status read before a change goes out with the change (presence R1, R7, R8, R9).
 */
export class LatestStatuses {
	private heard = 0;

	private readonly latest = new Map<string, { heard: number; status: UserStatus | undefined }>();

	/** The point a read starts from: a change heard after it is newer than what the read returns. */
	mark(): number {
		return this.heard;
	}

	/** Records a change of a user's status, and returns the point it was heard at. */
	note(uid: string, status: UserStatus | undefined): number {
		this.heard += 1;
		this.latest.set(uid, { heard: this.heard, status });
		return this.heard;
	}

	/** The status to send for a user whose status `read` was taken at `mark`. */
	since(uid: string, mark: number, read: UserStatus | undefined): UserStatus | undefined {
		const latest = this.latest.get(uid);
		return latest && latest.heard > mark ? latest.status : read;
	}
}
