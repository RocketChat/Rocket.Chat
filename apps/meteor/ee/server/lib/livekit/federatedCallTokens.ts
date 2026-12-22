/**
 * How long a token for a federated call lasts. Federated calls share one SFU room per Matrix room, so a token must not
 * outlive the call it was for by much. It is only checked when connecting: LiveKit hands connected participants fresh
 * tokens, which their client reconnects with, and a client that has to start over asks for a new one.
 */
export const FEDERATED_CALL_TOKEN_TTL_SECONDS = 10 * 60;
