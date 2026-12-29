import { ClientSafeError, FederationMatrix } from '@rocket.chat/core-services';

/** Refuses the invite as a whole when the federation allow list leaves out the domain of any of `usernames`. */
export async function assertFederationDomainsAllowed(usernames: string[]): Promise<void> {
	if ((await FederationMatrix.findUsersFromDisallowedDomains(usernames)).length) {
		throw new ClientSafeError('error-federation-domain-not-allowed', "This domain isn't allowed for federation by your administrator");
	}
}
