import { SHA256 } from '@rocket.chat/sha256';
import bcrypt from 'bcrypt';

export type Password = string | { digest: string; algorithm: 'sha-256' };

export const BCRYPT_ROUNDS = 10;

// Must produce the digest the web client sends; node:crypto differs for characters outside the BMP
function getPasswordDigest(password: Password): string {
	if (typeof password === 'string') {
		return SHA256(password);
	}
	return password.digest.toLowerCase();
}

export function hashPassword(password: Password): Promise<string> {
	return bcrypt.hash(getPasswordDigest(password), BCRYPT_ROUNDS);
}

export function verifyPassword(password: Password, passwordHash: string): Promise<boolean> {
	return bcrypt.compare(getPasswordDigest(password), passwordHash);
}
