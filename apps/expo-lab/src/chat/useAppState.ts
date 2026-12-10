import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

type Callbacks = { onForeground?: () => void; onBackground?: () => void };

export function useAppState({ onForeground, onBackground }: Callbacks) {
	const latest = useRef<Callbacks>({ onForeground, onBackground });
	latest.current = { onForeground, onBackground };

	useEffect(() => {
		let previous = AppState.currentState;
		const sub = AppState.addEventListener('change', (next) => {
			if (previous === 'active' && next !== 'active') latest.current.onBackground?.();
			if (previous !== 'active' && next === 'active') latest.current.onForeground?.();
			previous = next;
		});
		return () => sub.remove();
	}, []);
}
