import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';

export const useCheckRegistrationSecret = (hash?: string) => {
	const checkRegistrationSecret = useEndpoint('POST', '/v1/users.checkRegistrationSecret');

	return useQuery({
		queryKey: ['secretURL', hash],

		queryFn: async () => {
			if (!hash) {
				return false;
			}
			const { valid } = await checkRegistrationSecret({ secret: hash });
			return valid;
		},
	});
};
