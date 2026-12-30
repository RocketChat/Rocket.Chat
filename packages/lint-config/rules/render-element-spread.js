// Enforce the spread contract required by zero-runtime Fuselage frames.

const isStyledCall = (node) => {
	if (node?.type !== 'CallExpression') return false;
	return node.callee.type === 'Identifier' && node.callee.name === 'styled';
};

const renderedElements = (expression) => {
	switch (expression?.type) {
		case 'JSXElement':
			return [expression];
		case 'ConditionalExpression':
			return [...renderedElements(expression.consequent), ...renderedElements(expression.alternate)];
		case 'LogicalExpression':
			return [...renderedElements(expression.left), ...renderedElements(expression.right)];
		default:
			return [];
	}
};

/** @type {import('eslint').Rule.RuleModule} */
export default {
	meta: {
		type: 'problem',
		docs: {
			description:
				'A frame takes no spread, and the element it renders takes a spread only of a safe call: zero-runtime lets the frame className overwrite the spread, the runtime joins both. A frame that draws its own element takes a safe call for it',
		},
		schema: [
			{
				type: 'object',
				properties: {
					// Calls that return a closed list of attributes without a className, such as ariaAndDataAttributes
					safeCalls: { type: 'array', items: { type: 'string' } },
					// Primitives that draw their own element, and hand it what their frames are given
					selfDrawn: { type: 'array', items: { type: 'string' } },
				},
				additionalProperties: false,
			},
		],
		messages: {
			frameSpread: 'A frame takes only its variants, `className` and `children`: pass each one by name, never `{...props}`.',
			renderSpread:
				'Only a safe call (`ariaAndDataAttributes`, `openStyle`, a `pick…` helper) may be spread on an element: anything else may carry a `className`, which the compiled frame drops.',
		},
	},
	create(context) {
		const { sourceCode } = context;
		const safeCalls = new Set(context.options[0]?.safeCalls ?? []);
		const selfDrawn = new Set(context.options[0]?.selfDrawn ?? []);
		const frames = new Set();
		const spreads = [];

		const isSafeSpread = (expression) =>
			expression?.type === 'CallExpression' && expression.callee.type === 'Identifier' && safeCalls.has(expression.callee.name);

		const bindingOf = (name, node) => {
			for (let scope = sourceCode.getScope(node); scope; scope = scope.upper) {
				const variable = scope.set.get(name);
				if (variable) return variable;
			}
			return undefined;
		};

		const drawsItself = (variable, seen = new Set()) => {
			if (!variable || seen.has(variable)) return false;
			seen.add(variable);
			return variable.defs.some(({ type, node }) => {
				if (type === 'ImportBinding') return selfDrawn.has(node.imported?.name);
				const base = isStyledCall(node.init) ? node.init.arguments[0] : undefined;
				return base?.type === 'Identifier' && drawsItself(bindingOf(base.name, node), seen);
			});
		};

		return {
			'VariableDeclarator'(node) {
				if (node.id.type !== 'Identifier' || !isStyledCall(node.init)) return;
				for (const variable of sourceCode.getDeclaredVariables(node)) frames.add(variable);
			},
			'JSXOpeningElement'(node) {
				if (node.name.type !== 'JSXIdentifier') return;
				for (const attribute of node.attributes) {
					if (attribute.type === 'JSXSpreadAttribute') spreads.push({ binding: bindingOf(node.name.name, node), attribute });
				}
			},
			'JSXAttribute'(node) {
				if (node.name.type !== 'JSXIdentifier' || node.name.name !== 'render') return;
				if (node.value?.type !== 'JSXExpressionContainer') return;

				for (const element of renderedElements(node.value.expression)) {
					for (const attribute of element.openingElement.attributes) {
						if (attribute.type === 'JSXSpreadAttribute' && !isSafeSpread(attribute.argument)) {
							context.report({ node: attribute, messageId: 'renderSpread' });
						}
					}
				}
			},
			// A frame can be declared below the component that renders it
			'Program:exit'() {
				for (const { binding, attribute } of spreads) {
					if (!binding || !frames.has(binding)) continue;
					if (!drawsItself(binding)) context.report({ node: attribute, messageId: 'frameSpread' });
					else if (!isSafeSpread(attribute.argument)) context.report({ node: attribute, messageId: 'renderSpread' });
				}
			},
		};
	},
};
