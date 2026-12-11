import { css } from '@rocket.chat/css-in-js';
import { Box, Icon, IconButton } from '@rocket.chat/fuselage';
import type { Keys } from '@rocket.chat/icons';
import { GenericMenu } from '@rocket.chat/ui-client';
import type { GenericMenuItemProps } from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import { useScreenInk } from '../context.js';
import type { InkColor, InkPen, InkTool } from '../lib/ink.js';
import { INK_COLORS, INK_SHAPE_TOOLS } from '../lib/ink.js';
import { INK_COLOR_VALUES } from '../lib/inkColors.js';

const TOOL_ICONS: Record<Exclude<InkTool, 'rectangle'>, Keys> = {
	pen: 'pencil',
	circle: 'circle-unfilled',
	line: 'h-bar',
	arrow: 'arrow-up-right',
	eraser: 'eraser',
};

const TOOL_LABELS: Record<InkTool, string> = {
	pen: 'Annotation_tool_pen',
	circle: 'Annotation_tool_circle',
	rectangle: 'Annotation_tool_rectangle',
	line: 'Annotation_tool_line',
	arrow: 'Annotation_tool_arrow',
	eraser: 'Annotation_tool_eraser',
};

const COLOR_LABELS: Record<InkColor, string> = {
	red: 'Annotation_color_red',
	blue: 'Annotation_color_blue',
	yellow: 'Annotation_color_yellow',
};

const swatchStyles = css`
	width: 1rem;
	height: 1rem;
	border-radius: 50%;
`;

/* Stands in for a rectangle icon, which `@rocket.chat/icons` does not have: drawn to the weight of its outlines. */
const rectangleGlyph = (
	<svg width='20' height='20' viewBox='0 0 32 32' fill='none' stroke='currentColor' strokeWidth='2' aria-hidden>
		<rect x='7' y='9' width='18' height='14' rx='1' />
	</svg>
);

const chosenMark = <Icon name='check' size='x20' />;

export type InkMenuProps = {
	pen: InkPen;
	onPenChange: (pen: InkPen) => void;
};

/** What the sharer draws on their own screen with, and how they wipe it or stop drawing. */
const InkMenu = ({ pen, onPenChange }: InkMenuProps) => {
	const { t } = useTranslation();
	const { clear } = useScreenInk();

	const toolItem = (tool: InkTool): GenericMenuItemProps => ({
		id: tool,
		...(tool === 'rectangle' ? { status: rectangleGlyph } : { icon: TOOL_ICONS[tool] }),
		content: t(TOOL_LABELS[tool]),
		addon: pen.tool === tool ? chosenMark : undefined,
		onClick: () => onPenChange({ ...pen, tool }),
	});

	const colorItems = INK_COLORS.map((color): GenericMenuItemProps => ({
		id: color,
		status: <Box className={swatchStyles} style={{ backgroundColor: INK_COLOR_VALUES[color] }} />,
		content: t(COLOR_LABELS[color]),
		addon: pen.color === color ? chosenMark : undefined,
		// Choosing a colour is choosing to draw with it: the pen is picked up when no tool that draws is held.
		onClick: () => onPenChange({ tool: pen.tool && pen.tool !== 'eraser' ? pen.tool : 'pen', color }),
	}));

	// Stopping ends the annotation for everyone: the drawing goes with the tool.
	const stop = () => {
		clear();
		onPenChange({ ...pen, tool: null });
	};

	const sections = [
		{ items: INK_SHAPE_TOOLS.map(toolItem) },
		{ title: t('Color'), items: colorItems },
		{ items: [{ id: 'clear', icon: 'trash' as const, content: t('Annotation_clear_all'), onClick: clear }, toolItem('eraser')] },
		...(pen.tool ? [{ items: [{ id: 'stop', icon: 'cross' as const, content: t('Stop_annotating'), onClick: stop }] }] : []),
	];

	return (
		<GenericMenu
			detached
			title={t('Annotate_your_screen')}
			icon='pencil'
			placement='bottom-end'
			pressed={pen.tool !== null}
			sections={sections}
			button={<IconButton icon='pencil' size='small' variant='secondary' />}
		/>
	);
};

export default InkMenu;
