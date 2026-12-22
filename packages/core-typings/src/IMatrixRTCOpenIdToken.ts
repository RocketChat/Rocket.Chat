/** An OpenID token this server issued for one of its users, for another homeserver's token service to check here. */
export interface IMatrixRTCOpenIdToken {
	/** The token's SHA-256 hash: the token itself is never kept. */
	_id: string;
	/** The Matrix user the token vouches for. */
	sub: string;
	expiresAt: Date;
}
