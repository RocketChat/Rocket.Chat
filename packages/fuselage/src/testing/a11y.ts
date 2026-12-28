// A story's axe rules replace the ones of the preview, so the contrast opt-out of the preview is repeated here.
export const skipA11yRules = (...ids: string[]) => ({
	a11y: { config: { rules: [...ids, 'color-contrast'].map((id) => ({ id, enabled: false })) } },
});
