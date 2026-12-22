import { useLoginWithTokenRoute, useRouter } from '@rocket.chat/ui-contexts';
import { useEffect } from 'react';

const LoginTokenRoute = () => {
	const router = useRouter();
	const loginMethod = useLoginWithTokenRoute();

	useEffect(() => {
		void loginMethod(router.getRouteParameters().token, (error) => {
			if (error) {
				console.error(error);
			}
			router.navigate('/');
		}).catch(() => undefined);
	}, [loginMethod, router]);

	return null;
};

export default LoginTokenRoute;
