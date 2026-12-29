import { useRef, useEffect } from 'react';
import type { AllHTMLAttributes, RefObject } from 'react';

export const useFileInput = (containerRef: RefObject<HTMLElement | null>, props: AllHTMLAttributes<HTMLInputElement>) => {
	const fileInputRef = useRef<HTMLInputElement>(undefined);

	useEffect(() => {
		const { current: container } = containerRef;
		if (!container) {
			return;
		}

		const fileInput = document.createElement('input');
		fileInput.setAttribute('style', 'display: none;');
		Object.entries(props).forEach(([key, value]) => {
			fileInput.setAttribute(key, value);
		});

		container.appendChild(fileInput);
		fileInputRef.current = fileInput;

		return (): void => {
			fileInputRef.current = undefined;
			fileInput.remove();
		};
	}, [containerRef, props]);

	return fileInputRef;
};
