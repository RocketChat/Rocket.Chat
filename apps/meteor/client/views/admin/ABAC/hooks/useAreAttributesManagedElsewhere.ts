import { useActiveSecurityPolicy } from './useActiveSecurityPolicy';
import { useIsExternalAttributeStore } from './useIsExternalAttributeStore';

/**
 * Whether attribute definitions come from somewhere other than the Room attributes tab: an external PDP's store,
 * or the active security policy, which generates them.
 */
export const useAreAttributesManagedElsewhere = (): boolean => {
	const isExternalStore = useIsExternalAttributeStore();
	const { data: securityPolicy } = useActiveSecurityPolicy();

	return isExternalStore || Boolean(securityPolicy);
};
