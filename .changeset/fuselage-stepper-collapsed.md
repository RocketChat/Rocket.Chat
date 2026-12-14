---
'@rocket.chat/fuselage': minor
---

Adds `StepperCollapsed`: a `Stepper` folded into a single icon button that unfolds in its place in 130ms, with an optional control before it such as a button that resets the value. The caller keeps `expanded`: pressing the button asks to expand and moves the focus to its step-up button, and folding it back while the focus is inside returns the focus to the button. Expanding pushes whatever sits after it in the layout.
