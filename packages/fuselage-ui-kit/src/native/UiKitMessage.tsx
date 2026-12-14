import * as UiKit from '@rocket.chat/ui-kit';
import { Component, useMemo, type ReactElement, type ReactNode } from 'react';
import { View, useColorScheme } from 'react-native';

import { Unsupported } from './Unsupported';
import { CardBlock, InfoCardBlock } from './blocks/card';
import { CarouselBlock } from './blocks/carousel';
import { ContainerBlock } from './blocks/container';
import WebContextActionsBlock from '../blocks/ContextActionsBlock';
import { CheckboxElement, LinearScaleElement, OverflowElement, RadioButtonElement, ToggleSwitchElement } from './blocks/controls';
import { DataTableBlock } from './blocks/dataTable';
import { DataVisualizationBlock } from './blocks/dataVisualization';
import { DatePickerElement, DateTimePickerElement, TimePickerElement } from './blocks/datepicker';
import { ButtonElement, ImageElement } from './blocks/elements';
import { FileInputElement } from './blocks/fileInput';
import { FeedbackButtonsElement, IconButtonElement } from './blocks/icon';
import WebIconElement from '../elements/IconElement';
import {
	EmailTextInputElement,
	InputBlock,
	NumberInputElement,
	PlainTextInputElement,
	RichTextInputElement,
	UrlTextInputElement,
} from './blocks/input';
import { ContextBlock as NativeContextBlock, MarkdownBlock } from './blocks/layout';
import WebSectionBlock from '../blocks/SectionBlock';
import { LayoutGridBlock } from './blocks/layoutGrid';
import { ImageBlock, VideoBlock } from './blocks/media';
import { PlanBlock } from './blocks/plan';
import { PreviewBlock } from './blocks/preview';
import { RichTextBlock } from './blocks/richText';
import { MultiStaticSelectElement, StaticSelectElement } from './blocks/select';
import {
	ChannelsSelectElement,
	ConversationsSelectElement,
	ExternalSelectElement,
	MultiChannelsSelectElement,
	MultiConversationsSelectElement,
	MultiExternalSelectElement,
	MultiUsersSelectElement,
	UsersSelectElement,
} from './blocks/serverSelect';
import { TableBlock } from './blocks/table';
import { TaskCardBlock } from './blocks/taskCard';
import { VideoConferenceBlock } from './blocks/videoConference';
import { UiKitContext, type UiKitAction } from './context';
import { renderTextObject } from './text';
import WebActionsBlock from '../blocks/ActionsBlock';
import WebAlertBlock from '../blocks/AlertBlock';
import WebCalloutBlock from '../blocks/CalloutBlock';
import WebDividerBlock from '../blocks/DividerBlock';
import WebHeaderBlock from '../blocks/HeaderBlock';

class BlockBoundary extends Component<{ type: string; children: ReactNode }, { failed: boolean }> {
	override state = { failed: false };

	static getDerivedStateFromError() {
		return { failed: true };
	}

	override render() {
		return this.state.failed ? <Unsupported type={`${this.props.type} (malformed)`} /> : this.props.children;
	}
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

export class NativeSurfaceRenderer extends UiKit.SurfaceRenderer<ReactElement> {
	public constructor() {
		super(UiKit.messageSurfaceLayoutBlockTypes);
	}

	override render(blocks: readonly UiKit.Block[], conditions?: UiKit.Conditions): ReactElement[] {
		if (!Array.isArray(blocks)) return [];

		return blocks.map((block, index) => {
			const candidate: unknown = block;
			if (!isObject(candidate) || typeof candidate.type !== 'string') return <Unsupported key={index} type='malformed block' />;

			const rendered = super.render([block], conditions);
			const outsideSurface = rendered.length === 0 && candidate.type !== 'conditional';

			return (
				<BlockBoundary key={index} type={candidate.type}>
					{outsideSurface ? <Unsupported type={candidate.type} /> : <>{rendered}</>}
				</BlockBoundary>
			);
		});
	}

	override renderActionsBlockElement(block: UiKit.BlockElement, index: number) {
		return isObject(block) ? (
			this.orPlaceholder(block, super.renderActionsBlockElement(block, index))
		) : (
			<Unsupported type='malformed element' />
		);
	}

	override renderContextBlockElement(block: UiKit.TextObject | UiKit.BlockElement, index: number) {
		return isObject(block) ? (
			this.orPlaceholder(block, super.renderContextBlockElement(block, index))
		) : (
			<Unsupported type='malformed element' />
		);
	}

	override renderSectionAccessoryBlockElement(block: UiKit.BlockElement, index: number) {
		return isObject(block) ? (
			this.orPlaceholder(block, super.renderSectionAccessoryBlockElement(block, index))
		) : (
			<Unsupported type='malformed element' />
		);
	}

	private orPlaceholder(element: unknown, rendered: ReactElement | null) {
		if (rendered) return rendered;
		return <Unsupported type={isObject(element) && typeof element.type === 'string' ? element.type : 'malformed element'} />;
	}

	plain_text(textObject: UiKit.PlainText, context: UiKit.BlockContext, index: number) {
		return renderTextObject(textObject, context, index);
	}

	mrkdwn(textObject: UiKit.Markdown, context: UiKit.BlockContext, index: number) {
		return renderTextObject(textObject, context, index);
	}

	section(block: UiKit.SectionBlock, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? (
			<WebSectionBlock key={index} block={block} context={context} index={index} surfaceRenderer={this} />
		) : null;
	}

	header(block: UiKit.HeaderBlock, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? (
			<WebHeaderBlock key={index} block={block} context={context} index={index} surfaceRenderer={this} />
		) : null;
	}

	divider(block: UiKit.DividerBlock, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? (
			<WebDividerBlock key={index} block={block} context={context} index={index} surfaceRenderer={this} />
		) : null;
	}

	markdown(block: UiKit.MarkdownBlock, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? <MarkdownBlock key={index} block={block} renderer={this} /> : null;
	}

	rich_text(block: UiKit.RichTextBlock, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? <RichTextBlock key={index} block={block} renderer={this} /> : null;
	}

	actions(block: UiKit.ActionsBlock, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? (
			<WebActionsBlock key={index} block={block} context={context} index={index} surfaceRenderer={this} />
		) : null;
	}

	context(block: UiKit.ContextBlock, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? <NativeContextBlock key={index} block={block} renderer={this} /> : null;
	}

	callout(block: UiKit.CalloutBlock, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? (
			<WebCalloutBlock key={index} block={block} context={context} index={index} surfaceRenderer={this} />
		) : null;
	}

	alert(block: UiKit.AlertBlock, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? (
			<WebAlertBlock key={index} block={block} context={context} index={index} surfaceRenderer={this} />
		) : null;
	}

	image(block: UiKit.ImageBlock | UiKit.ImageElement, context: UiKit.BlockContext, index: number) {
		if (context === UiKit.BlockContext.BLOCK) return <ImageBlock key={index} block={block} renderer={this} />;
		return <ImageElement key={index} block={block} context={context} />;
	}

	video(block: UiKit.VideoBlock, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? <VideoBlock key={index} block={block} renderer={this} /> : null;
	}

	video_conf(block: UiKit.VideoConferenceBlock, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? <VideoConferenceBlock key={index} block={block} /> : null;
	}

	carousel(block: UiKit.CarouselBlock, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? <CarouselBlock key={index} block={block} renderer={this} /> : null;
	}

	task_card(block: UiKit.TaskCardBlock, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? <TaskCardBlock key={index} block={block} renderer={this} /> : null;
	}

	plan(block: UiKit.PlanBlock, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? <PlanBlock key={index} block={block} renderer={this} /> : null;
	}

	container(block: UiKit.ContainerBlock, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? <ContainerBlock key={index} block={block} renderer={this} /> : null;
	}

	button(block: UiKit.ButtonElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : <ButtonElement key={`${index}:${block.actionId}`} block={block} />;
	}

	toggle_switch(block: UiKit.ToggleSwitchElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : <ToggleSwitchElement key={`${index}:${block.actionId}`} block={block} />;
	}

	checkbox(block: UiKit.CheckboxElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : <CheckboxElement key={`${index}:${block.actionId}`} block={block} />;
	}

	radio_button(block: UiKit.RadioButtonElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : <RadioButtonElement key={`${index}:${block.actionId}`} block={block} />;
	}

	linear_scale(block: UiKit.LinearScaleElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : <LinearScaleElement key={`${index}:${block.actionId}`} block={block} />;
	}

	overflow(block: UiKit.OverflowElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : <OverflowElement key={`${index}:${block.actionId}`} block={block} />;
	}

	input(block: UiKit.InputBlock, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? <InputBlock key={index} block={block} renderer={this} /> : null;
	}

	plain_text_input(block: UiKit.PlainTextInputElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : <PlainTextInputElement key={`${index}:${block.actionId}`} block={block} />;
	}

	number_input(block: UiKit.NumberInputElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : <NumberInputElement key={`${index}:${block.actionId}`} block={block} />;
	}

	email_text_input(block: UiKit.EmailTextInputElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : <EmailTextInputElement key={`${index}:${block.actionId}`} block={block} />;
	}

	url_text_input(block: UiKit.UrlTextInputElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : <UrlTextInputElement key={`${index}:${block.actionId}`} block={block} />;
	}

	rich_text_input(block: UiKit.RichTextInputElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : <RichTextInputElement key={`${index}:${block.actionId}`} block={block} />;
	}

	table(block: UiKit.TableBlock, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? <TableBlock key={index} block={block} renderer={this} /> : null;
	}

	data_table(block: UiKit.DataTableBlock, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? <DataTableBlock key={index} block={block} /> : null;
	}

	data_visualization(block: UiKit.DataVisualizationBlock, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? <DataVisualizationBlock key={index} block={block} /> : null;
	}

	datepicker(block: UiKit.DatePickerElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : <DatePickerElement key={`${index}:${block.actionId}`} block={block} />;
	}

	datetimepicker(block: UiKit.DateTimePickerElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : <DateTimePickerElement key={`${index}:${block.actionId}`} block={block} />;
	}

	time_picker(block: UiKit.TimePickerElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : <TimePickerElement key={`${index}:${block.actionId}`} block={block} />;
	}

	static_select(block: UiKit.StaticSelectElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : <StaticSelectElement key={`${index}:${block.actionId}`} block={block} />;
	}

	multi_static_select(block: UiKit.MultiStaticSelectElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : <MultiStaticSelectElement key={`${index}:${block.actionId}`} block={block} />;
	}

	icon(block: UiKit.IconElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : (
			<WebIconElement key={index} block={block} context={context} index={index} surfaceRenderer={this} />
		);
	}

	icon_button(block: UiKit.IconButtonElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : <IconButtonElement key={`${index}:${block.actionId}`} block={block} />;
	}

	feedback_buttons(block: UiKit.FeedbackButtonsElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : <FeedbackButtonsElement key={`${index}:${block.actionId}`} block={block} />;
	}

	card(block: UiKit.CardBlock, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? <CardBlock key={index} block={block} renderer={this} /> : null;
	}

	info_card(block: UiKit.InfoCardBlock, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? <InfoCardBlock key={index} block={block} renderer={this} /> : null;
	}

	preview(block: UiKit.PreviewBlock, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? <PreviewBlock key={index} block={block} renderer={this} /> : null;
	}

	context_actions(block: UiKit.ContextActionsBlock, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? (
			<WebContextActionsBlock key={index} block={block} context={context} index={index} surfaceRenderer={this} />
		) : null;
	}

	layout(block: UiKit.LayoutGridBlock, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? <LayoutGridBlock key={index} block={block} renderer={this} /> : null;
	}

	users_select(block: UiKit.UsersSelectElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : <UsersSelectElement key={`${index}:${block.actionId}`} block={block} />;
	}

	multi_users_select(block: UiKit.MultiUsersSelectElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : <MultiUsersSelectElement key={`${index}:${block.actionId}`} block={block} />;
	}

	channels_select(block: UiKit.ChannelsSelectElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : <ChannelsSelectElement key={`${index}:${block.actionId}`} block={block} />;
	}

	multi_channels_select(block: UiKit.MultiChannelsSelectElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : <MultiChannelsSelectElement key={`${index}:${block.actionId}`} block={block} />;
	}

	conversations_select(block: UiKit.ConversationsSelectElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : <ConversationsSelectElement key={`${index}:${block.actionId}`} block={block} />;
	}

	multi_conversations_select(block: UiKit.MultiConversationsSelectElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : (
			<MultiConversationsSelectElement key={`${index}:${block.actionId}`} block={block} />
		);
	}

	external_select(block: UiKit.ExternalSelectElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : <ExternalSelectElement key={`${index}:${block.actionId}`} block={block} />;
	}

	multi_external_select(block: UiKit.MultiExternalSelectElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : <MultiExternalSelectElement key={`${index}:${block.actionId}`} block={block} />;
	}

	file_input(block: UiKit.FileInputElement, context: UiKit.BlockContext, index: number) {
		return context === UiKit.BlockContext.BLOCK ? null : <FileInputElement key={`${index}:${block.actionId}`} block={block} />;
	}
}

type UiKitMessageProps = { blocks: readonly UiKit.Block[]; onAction?: (action: UiKitAction) => void };

const noop = () => undefined;

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function UiKitMessage({ blocks, onAction = noop }: UiKitMessageProps) {
	// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unresolved in the lint environment
	const colorScheme = useColorScheme();
	const theme = colorScheme === 'dark' ? 'dark' : 'light';
	const renderer = useMemo(() => new NativeSurfaceRenderer(), []);
	const value = useMemo(() => ({ surface: 'message' as const, theme, onAction }), [theme, onAction]);

	return (
		<UiKitContext.Provider value={value}>
			<View style={{ gap: 8 }}>{renderer.render(blocks)}</View>
		</UiKitContext.Provider>
	);
}
