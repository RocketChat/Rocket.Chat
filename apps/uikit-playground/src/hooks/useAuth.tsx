import { createContext, useContext } from 'react';

import type { userType } from '../Context/initialState';

const AuthContext = createContext<{
	user?: userType;
	login?: (data: userType) => Promise<void>;
	logout?: () => void;
}>({});

export const useAuth = () => useContext(AuthContext);
