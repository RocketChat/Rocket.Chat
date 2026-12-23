/** A proof is only valid for this account, device and newly authenticated login. */
export const matrixResumeStatement = (uid: string, userId: string, deviceId: string, loginId: string): string =>
	JSON.stringify(['rc-matrix-resume-v1', uid, userId, deviceId, loginId]);
