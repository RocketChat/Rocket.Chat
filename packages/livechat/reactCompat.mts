// `react` for the widget: Preact's compat layer plus React 19's `use`, which it lacks. Fuselage only reads contexts with it.
import { useContext } from 'preact/compat';

// @ts-expect-error Preact declares a CommonJS namespace but its ESM build has named exports.
// oxlint-disable-next-line import/export -- Preact exposes named exports in its ESM build.
export * from 'preact/compat';
export { default } from 'preact/compat';

export const use: typeof useContext = (context) => useContext(context);
