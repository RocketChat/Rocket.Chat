/** The parts of the Web Crypto API the encryption uses. */
export type CryptoProvider = Pick<Crypto, 'subtle' | 'getRandomValues' | 'randomUUID'>;

let provider: CryptoProvider | undefined;

/** Replaces the global `crypto`, for platforms that have none, such as React Native. Pass `undefined` to go back to the global. */
export const setCrypto = (crypto: CryptoProvider | undefined): void => {
	provider = crypto;
};

export const getCrypto = (): CryptoProvider => {
	const crypto = provider ?? globalThis.crypto;
	if (!crypto) {
		throw new Error('No Web Crypto implementation: call setCrypto() before using end-to-end encryption');
	}
	return crypto;
};
