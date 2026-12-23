import { useLoginWithTokenRoute, useRouter } from '@rocket.chat/ui-contexts';
import { useEffect, useRef } from 'react';

const LoginTokenRoute = () => {
	const router = useRouter();
	const loginMethod = useLoginWithTokenRoute();
	const submittedTokenRef = useRef<string | undefined>(undefined);

	useEffect(() => {
		const { token } = router.getRouteParameters();
		// Guard against re-submitting the one-time token when `loginMethod` gets a new identity as `isLoggingIn` flips.
		if (!token || submittedTokenRef.current === token) {
			return;
		}
		submittedTokenRef.current = token;

		void loginMethod(token, (error) => {
			if (error) {
				console.error(error);
			}
			router.navigate('/');
		}).catch(() => undefined);
	}, [loginMethod, router]);

	return null;
};

export default LoginTokenRoute;
