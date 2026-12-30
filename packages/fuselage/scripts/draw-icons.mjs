import { dirname, join, relative, resolve } from 'node:path';

import { parseAst } from 'vite';

const primitives = join(import.meta.dirname, '../src/primitives');
const iconModules = [primitives, ...['index', 'Icon', 'Icon/index', 'Icon/Icon'].map((module) => join(primitives, module))];

const walk = (node, visit, parent) => {
	if (Array.isArray(node)) {
		node.forEach((child) => walk(child, visit, parent));
	} else if (typeof node?.type === 'string') {
		visit(node, parent);
		Object.values(node).forEach((child) => walk(child, visit, node));
	}
};

const isName = (node, names) => node?.type === 'Identifier' && names.has(node.name);

const isFrameOf = (node, names) => node?.type === 'CallExpression' && node.callee.name === 'styled' && isName(node.arguments[0], names);

/** The local name of the primitive `Icon`, and the names of the frames the module declares from it. */
const iconFrames = (file, program) => {
	const isIconImport = (node) =>
		node.type === 'ImportDeclaration' &&
		node.source.value.startsWith('.') &&
		iconModules.includes(resolve(dirname(file), node.source.value));
	const names = new Set(
		program.body
			.filter(isIconImport)
			.flatMap(({ specifiers }) => specifiers.filter(({ imported }) => imported?.name === 'Icon').map(({ local }) => local.name)),
	);

	walk(program, (node) => {
		if (node.type === 'VariableDeclarator' && isFrameOf(node.init, names)) {
			names.add(node.id.name);
		}
	});

	return names;
};

/** Whether the node only exists for the type checker: a cast is a value. */
const isType = ({ type }) => type.startsWith('TS') && !['TSAsExpression', 'TSSatisfiesExpression', 'TSNonNullExpression'].includes(type);

/** Finds where an icon frame is anything but rendered or extended, so that no icon is left without its glyph. */
const findStray = (program, names) => {
	let stray;
	walk(program, (node, parent) => {
		const exported =
			node.type === 'ExportNamedDeclaration' ? node.declaration?.declarations?.find(({ id }) => isName(id, names)) : undefined;
		const isReference =
			isName(node, names) &&
			parent.type !== 'ImportSpecifier' &&
			!(parent.type === 'VariableDeclarator' && parent.id === node && isFrameOf(parent.init, names)) &&
			!isFrameOf(parent, names) &&
			!isType(parent) &&
			!(parent.type === 'MemberExpression' && parent.property === node && !parent.computed) &&
			!(parent.type === 'Property' && parent.key === node && parent.value !== node && !parent.computed);
		stray ??= exported?.id.name ?? (isReference ? node.name : undefined);
	});
	return stray;
};

/** The names a module takes from Fuselage's helpers, whose calls the lint rule allows in a spread. */
const helpersOf = (program) =>
	new Set(
		program.body
			.filter(({ type, source }) => type === 'ImportDeclaration' && /\/helpers\//.test(source.value))
			.flatMap(({ specifiers }) => specifiers.map(({ local }) => local.name)),
	);

/** Whether an attribute is for the element of the icon. The compiler rejects any other it can't place, so none is lost. */
const isForElement = ({ type, name, argument }, helpers) =>
	type === 'JSXSpreadAttribute'
		? argument.type === 'CallExpression' && isName(argument.callee, helpers)
		: /^(ref|id|title|role|testID|(aria|data)-.*|on(?!Press|LongPress)[A-Z].*)$/.test(name.name);

/**
 * Turns the `name` of every icon a module renders into the glyph and the classes of that icon, and gives it the
 * element of the primitive, with the attributes the caller gives the icon. The primitive does it at run time, and the
 * compiler can't: it drops an element that is a default, doesn't take a name it only knows then, and takes no spread on
 * a frame, nor a handler or a `ref` on one that is given its element.
 *
 * @param {string} file
 * @param {string} code
 * @param {import('magic-string').default} output
 */
export const drawIcons = (file, code, output) => {
	if (!/\bIcon\b/.test(code)) {
		return;
	}

	const program = parseAst(code, { lang: file.endsWith('x') ? 'tsx' : 'ts' });
	const names = iconFrames(file, program);
	const stray = findStray(program, names);
	if (stray) {
		throw new Error(
			`${file}: render or extend \`${stray}\` in the module that declares it, and only by its name: it is a frame of an icon`,
		);
	}

	const sourceOf = ({ value }) => {
		const { start, end } = value.type === 'JSXExpressionContainer' ? value.expression : value;
		return value.type === 'JSXExpressionContainer' ? code.slice(start, end) : JSON.stringify(value.value);
	};

	const helpers = helpersOf(program);
	const onElement = ({ name, start, end }) =>
		name?.name === 'testID' ? `data-testid${code.slice(name.end, end)}` : code.slice(start, end);

	let drawn = false;
	walk(program, (node) => {
		const opening = node.type === 'JSXElement' && node.openingElement;
		if (!opening || opening.name.type !== 'JSXIdentifier' || !names.has(opening.name.name)) {
			return;
		}

		const attribute = (key) => opening.attributes.find(({ name }) => name?.name === key);
		const name = attribute('name');
		if (!name || !opening.selfClosing || attribute('render')) {
			throw new Error(`${file}: \`${opening.name.name}\` takes the \`name\` of an icon, and neither children nor \`render\``);
		}

		const className = attribute('className');
		const classes = `className={fuselageIconClassName(${sourceOf(name)}${className ? `, ${sourceOf(className)}` : ''})}`;
		const given = opening.attributes.filter((attribute) => isForElement(attribute, helpers));
		const element = ["<i aria-hidden='true'", ...given.map(onElement), '/>'].join(' ');
		output.overwrite(name.start, name.end, `${classes} render={${element}}`);
		for (const { start, end } of className ? [className, ...given] : given) {
			output.remove(start, end);
		}
		output.overwrite(opening.end - 2, opening.end, `>{fuselageIconCharacter(${sourceOf(name)})}</${opening.name.name}>`);
		drawn = true;
	});

	if (drawn) {
		const glyph = relative(dirname(file), join(primitives, 'Icon/iconGlyph')).replaceAll('\\', '/');
		output.prepend(
			`import { iconCharacter as fuselageIconCharacter, iconClassName as fuselageIconClassName } from '${glyph.startsWith('.') ? glyph : `./${glyph}`}'; `,
		);
	}
};
