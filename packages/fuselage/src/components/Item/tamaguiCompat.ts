// AllHTMLAttributes uses Booleanish and DOM-specific event handler types that are incompatible
// with Tamagui's StackNonStyleProps. The mismatch is structural (React DOM vs React Native event
// signatures). Using a branded spread type at the internal boundary keeps the public API unchanged.
export type TamaguiSpreadProps = Record<string, unknown>;
