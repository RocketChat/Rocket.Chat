import * as UiKit from '@rocket.chat/ui-kit';
import type { ReactElement } from 'react';

import ActionsBlock from '../blocks/ActionsBlock';
import AlertBlock from '../blocks/AlertBlock';
import CalloutBlock from '../blocks/CalloutBlock';
import CardBlock from '../blocks/CardBlock';
import CarouselBlock from '../blocks/CarouselBlock';
import ContainerBlock from '../blocks/ContainerBlock';
import ContextActionsBlock from '../blocks/ContextActionsBlock';
import ContextBlock from '../blocks/ContextBlock';
import DataTableBlock from '../blocks/DataTableBlock';
import DataVisualizationBlock from '../blocks/DataVisualizationBlock';
import DividerBlock from '../blocks/DividerBlock';
import HeaderBlock from '../blocks/HeaderBlock';
import IframeBlock from '../blocks/IframeBlock';
import ImageBlock from '../blocks/ImageBlock';
import InfoCard from '../blocks/InfoCard';
import InputBlock from '../blocks/InputBlock';
import LayoutGridBlock from '../blocks/LayoutGridBlock';
import MarkdownBlock from '../blocks/MarkdownBlock';
import PlanBlock from '../blocks/PlanBlock';
import PreviewBlock from '../blocks/PreviewBlock';
import RichTextBlock from '../blocks/RichTextBlock';
import SectionBlock from '../blocks/SectionBlock';
import TableBlock from '../blocks/TableBlock';
import TaskCardBlock from '../blocks/TaskCardBlock';
import VideoBlock from '../blocks/VideoBlock';
import { AppIdProvider } from '../contexts/AppIdContext';
import ButtonElement from '../elements/ButtonElement';
import ChannelsSelectElement from '../elements/ChannelsSelectElement/ChannelsSelectElement';
import MultiChannelsSelectElement from '../elements/ChannelsSelectElement/MultiChannelsSelectElement';
import CheckboxElement from '../elements/CheckboxElement';
import DatePickerElement from '../elements/DatePickerElement';
import DateTimePickerElement from '../elements/DateTimePickerElement';
import ExternalSelectElement from '../elements/ExternalSelectElement/ExternalSelectElement';
import MultiExternalSelectElement from '../elements/ExternalSelectElement/MultiExternalSelectElement';
import FeedbackButtonsElement from '../elements/FeedbackButtonsElement';
import FileInputElement from '../elements/FileInputElement';
import FormattedTextInputElement from '../elements/FormattedTextInputElement';
import IconButtonElement from '../elements/IconButtonElement';
import IconElement from '../elements/IconElement';
import ImageElement from '../elements/ImageElement';
import LinearScaleElement from '../elements/LinearScaleElement';
import MarkdownTextElement from '../elements/MarkdownTextElement';
import MultiStaticSelectElement from '../elements/MultiStaticSelectElement';
import OverflowElement from '../elements/OverflowElement';
import PlainTextElement from '../elements/PlainTextElement';
import PlainTextInputElement from '../elements/PlainTextInputElement';
import RadioButtonElement from '../elements/RadioButtonElement';
import RichTextInputElement from '../elements/RichTextInputElement';
import StaticSelectElement from '../elements/StaticSelectElement';
import TimePickerElement from '../elements/TimePickerElement';
import ToggleSwitchElement from '../elements/ToggleSwitchElement';
import MultiUsersSelectElement from '../elements/UsersSelectElement/MultiUsersSelectElement';
import UsersSelectElement from '../elements/UsersSelectElement/UsersSelectElement';

type TextObjectRenderers = {
	[TTextObject in UiKit.TextObject as TTextObject['type']]: (textObject: TTextObject, index: number) => ReactElement<any> | null;
};

const textObjectRenderers: TextObjectRenderers = {
	plain_text: (textObject, index) => <PlainTextElement key={index} textObject={textObject} />,
	mrkdwn: (textObject, index) => <MarkdownTextElement key={index} textObject={textObject} />,
};

export const renderTextObject = (textObject: UiKit.TextObject, context: UiKit.BlockContext, index: number) => {
	if (context === UiKit.BlockContext.BLOCK) {
		return null;
	}

	switch (textObject.type) {
		case 'plain_text':
			return textObjectRenderers.plain_text(textObject, index);

		case 'mrkdwn':
			return textObjectRenderers.mrkdwn(textObject, index);
	}
};

const isImageBlock = (
	_elementOrBlock: UiKit.ImageBlock | UiKit.ImageElement,
	context: UiKit.BlockContext,
): _elementOrBlock is UiKit.ImageBlock => context === UiKit.BlockContext.BLOCK;

type FuselageSurfaceRendererProps = ConstructorParameters<typeof UiKit.SurfaceRenderer>[0];

export abstract class FuselageSurfaceRenderer extends UiKit.SurfaceRenderer<ReactElement<any>> {
	public constructor(allowedBlocks?: FuselageSurfaceRendererProps) {
		super(allowedBlocks || ['actions', 'context', 'divider', 'image', 'input', 'section', 'preview', 'info_card']);
	}

	public plain_text(textObject: UiKit.PlainText, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return textObjectRenderers.plain_text(textObject, index);
	}

	public mrkdwn(textObject: UiKit.TextObject, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return <MarkdownTextElement key={index} textObject={textObject} />;
	}

	actions(block: UiKit.ActionsBlock, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return (
				<AppIdProvider key={index} appId={block.appId}>
					<ActionsBlock block={block} context={context} index={index} surfaceRenderer={this} />
				</AppIdProvider>
			);
		}

		return null;
	}

	preview(block: UiKit.PreviewBlock, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context !== UiKit.BlockContext.BLOCK) {
			return null;
		}
		return <PreviewBlock key={index} block={block} context={context} index={index} surfaceRenderer={this} />;
	}

	rich_text(block: UiKit.RichTextBlock, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context !== UiKit.BlockContext.BLOCK) {
			return null;
		}

		return (
			<AppIdProvider key={index} appId={block.appId}>
				<RichTextBlock block={block} context={context} index={index} surfaceRenderer={this} />
			</AppIdProvider>
		);
	}

	context(block: UiKit.ContextBlock, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return (
				<AppIdProvider key={index} appId={block.appId}>
					<ContextBlock block={block} context={context} index={index} surfaceRenderer={this} />
				</AppIdProvider>
			);
		}

		return null;
	}

	divider(block: UiKit.DividerBlock, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return (
				<AppIdProvider key={index} appId={block.appId}>
					<DividerBlock block={block} context={context} index={index} surfaceRenderer={this} />
				</AppIdProvider>
			);
		}

		return null;
	}

	image(block: UiKit.ImageBlock | UiKit.ImageElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (isImageBlock(block, context)) {
			return (
				<AppIdProvider key={index} appId={block.appId}>
					<ImageBlock block={block} context={context} index={index} surfaceRenderer={this} />
				</AppIdProvider>
			);
		}

		return <ImageElement key={index} block={block} context={context} index={index} surfaceRenderer={this} />;
	}

	input(block: UiKit.InputBlock, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return (
				<AppIdProvider key={block.element.actionId || index} appId={block.appId}>
					<InputBlock block={block} context={context} index={index} surfaceRenderer={this} />
				</AppIdProvider>
			);
		}

		return null;
	}

	section(block: UiKit.SectionBlock, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return (
				<AppIdProvider key={index} appId={block.appId}>
					<SectionBlock block={block} context={context} index={index} surfaceRenderer={this} />
				</AppIdProvider>
			);
		}

		return null;
	}

	button(block: UiKit.ButtonElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return (
			<AppIdProvider key={index} appId={block.appId}>
				<ButtonElement block={block} context={context} index={index} surfaceRenderer={this} />
			</AppIdProvider>
		);
	}

	datepicker(block: UiKit.DatePickerElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return (
			<AppIdProvider key={block.actionId || index} appId={block.appId}>
				<DatePickerElement block={block} context={context} index={index} surfaceRenderer={this} />
			</AppIdProvider>
		);
	}

	datetimepicker(block: UiKit.DateTimePickerElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return (
			<AppIdProvider key={block.actionId || index} appId={block.appId}>
				<DateTimePickerElement block={block} context={context} index={index} surfaceRenderer={this} />
			</AppIdProvider>
		);
	}

	static_select(block: UiKit.StaticSelectElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return (
			<AppIdProvider key={block.actionId || index} appId={block.appId}>
				<StaticSelectElement block={block} context={context} index={index} surfaceRenderer={this} />
			</AppIdProvider>
		);
	}

	multi_static_select(block: UiKit.MultiStaticSelectElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return (
			<AppIdProvider key={block.actionId || index} appId={block.appId}>
				<MultiStaticSelectElement block={block} context={context} index={index} surfaceRenderer={this} />
			</AppIdProvider>
		);
	}

	overflow(block: UiKit.OverflowElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return (
			<AppIdProvider key={index} appId={block.appId}>
				<OverflowElement block={block} context={context} index={index} surfaceRenderer={this} />
			</AppIdProvider>
		);
	}

	number_input(block: UiKit.NumberInputElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		return this.formattedTextInput(block, context, index);
	}

	email_text_input(block: UiKit.EmailTextInputElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		return this.formattedTextInput(block, context, index);
	}

	url_text_input(block: UiKit.UrlTextInputElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		return this.formattedTextInput(block, context, index);
	}

	private formattedTextInput(
		block: UiKit.NumberInputElement | UiKit.EmailTextInputElement | UiKit.UrlTextInputElement,
		context: UiKit.BlockContext,
		index: number,
	): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return (
			<AppIdProvider key={block.actionId || index} appId={block.appId}>
				<FormattedTextInputElement block={block} context={context} index={index} surfaceRenderer={this} />
			</AppIdProvider>
		);
	}

	plain_text_input(block: UiKit.PlainTextInputElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return (
			<AppIdProvider key={block.actionId || index} appId={block.appId}>
				<PlainTextInputElement block={block} context={context} index={index} surfaceRenderer={this} />
			</AppIdProvider>
		);
	}

	rich_text_input(block: UiKit.RichTextInputElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return (
			<AppIdProvider key={block.actionId || index} appId={block.appId}>
				<RichTextInputElement block={block} context={context} index={index} surfaceRenderer={this} />
			</AppIdProvider>
		);
	}

	linear_scale(block: UiKit.LinearScaleElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return (
			<AppIdProvider key={block.actionId || index} appId={block.appId}>
				<LinearScaleElement block={block} context={context} index={index} surfaceRenderer={this} />
			</AppIdProvider>
		);
	}

	toggle_switch(block: UiKit.ToggleSwitchElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return (
			<AppIdProvider key={block.actionId || index} appId={block.appId}>
				<ToggleSwitchElement block={block} context={context} index={index} surfaceRenderer={this} />
			</AppIdProvider>
		);
	}

	radio_button(block: UiKit.RadioButtonElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return (
			<AppIdProvider key={block.actionId || index} appId={block.appId}>
				<RadioButtonElement block={block} context={context} index={index} surfaceRenderer={this} />
			</AppIdProvider>
		);
	}

	checkbox(block: UiKit.CheckboxElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return (
			<AppIdProvider key={block.actionId || index} appId={block.appId}>
				<CheckboxElement block={block} context={context} index={index} surfaceRenderer={this} />
			</AppIdProvider>
		);
	}

	table(block: UiKit.TableBlock, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return (
				<AppIdProvider key={index} appId={block.appId}>
					<TableBlock block={block} context={context} index={index} surfaceRenderer={this} />
				</AppIdProvider>
			);
		}

		return null;
	}

	task_card(block: UiKit.TaskCardBlock, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return (
				<AppIdProvider key={index} appId={block.appId}>
					<TaskCardBlock block={block} context={context} index={index} surfaceRenderer={this} />
				</AppIdProvider>
			);
		}

		return null;
	}

	plan(block: UiKit.PlanBlock, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return (
				<AppIdProvider key={index} appId={block.appId}>
					<PlanBlock block={block} context={context} index={index} surfaceRenderer={this} />
				</AppIdProvider>
			);
		}

		return null;
	}

	iframe(block: UiKit.IframeBlock, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return (
				<AppIdProvider key={block.blockId || index} appId={block.appId}>
					<IframeBlock block={block} context={context} index={index} surfaceRenderer={this} />
				</AppIdProvider>
			);
		}

		return null;
	}

	video(block: UiKit.VideoBlock, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return (
				<AppIdProvider key={index} appId={block.appId}>
					<VideoBlock block={block} context={context} index={index} surfaceRenderer={this} />
				</AppIdProvider>
			);
		}

		return null;
	}

	context_actions(block: UiKit.ContextActionsBlock, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return (
				<AppIdProvider key={index} appId={block.appId}>
					<ContextActionsBlock block={block} context={context} index={index} surfaceRenderer={this} />
				</AppIdProvider>
			);
		}

		return null;
	}

	markdown(block: UiKit.MarkdownBlock, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return (
				<AppIdProvider key={index} appId={block.appId}>
					<MarkdownBlock block={block} context={context} index={index} surfaceRenderer={this} />
				</AppIdProvider>
			);
		}

		return null;
	}

	header(block: UiKit.HeaderBlock, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return (
				<AppIdProvider key={index} appId={block.appId}>
					<HeaderBlock block={block} context={context} index={index} surfaceRenderer={this} />
				</AppIdProvider>
			);
		}

		return null;
	}

	alert(block: UiKit.AlertBlock, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return (
				<AppIdProvider key={index} appId={block.appId}>
					<AlertBlock block={block} context={context} index={index} surfaceRenderer={this} />
				</AppIdProvider>
			);
		}

		return null;
	}

	card(block: UiKit.CardBlock, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return (
				<AppIdProvider key={index} appId={block.appId}>
					<CardBlock block={block} context={context} index={index} surfaceRenderer={this} />
				</AppIdProvider>
			);
		}

		return null;
	}

	carousel(block: UiKit.CarouselBlock, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return (
				<AppIdProvider key={index} appId={block.appId}>
					<CarouselBlock block={block} context={context} index={index} surfaceRenderer={this} />
				</AppIdProvider>
			);
		}

		return null;
	}

	data_table(block: UiKit.DataTableBlock, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return (
				<AppIdProvider key={index} appId={block.appId}>
					<DataTableBlock block={block} context={context} index={index} surfaceRenderer={this} />
				</AppIdProvider>
			);
		}

		return null;
	}

	data_visualization(block: UiKit.DataVisualizationBlock, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return (
				<AppIdProvider key={index} appId={block.appId}>
					<DataVisualizationBlock block={block} context={context} index={index} surfaceRenderer={this} />
				</AppIdProvider>
			);
		}

		return null;
	}

	container(block: UiKit.ContainerBlock, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return (
				<AppIdProvider key={index} appId={block.appId}>
					<ContainerBlock block={block} context={context} index={index} surfaceRenderer={this} />
				</AppIdProvider>
			);
		}

		return null;
	}

	layout(block: UiKit.LayoutGridBlock, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return (
				<AppIdProvider key={index} appId={block.appId}>
					<LayoutGridBlock block={block} context={context} index={index} surfaceRenderer={this} />
				</AppIdProvider>
			);
		}

		return null;
	}

	callout(block: UiKit.CalloutBlock, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return (
				<AppIdProvider key={index} appId={block.appId}>
					<CalloutBlock block={block} context={context} index={index} surfaceRenderer={this} />
				</AppIdProvider>
			);
		}

		return null;
	}

	time_picker(block: UiKit.TimePickerElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return (
			<AppIdProvider key={block.actionId || index} appId={block.appId}>
				<TimePickerElement block={block} context={context} index={index} surfaceRenderer={this} />
			</AppIdProvider>
		);
	}

	users_select(block: UiKit.UsersSelectElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return <UsersSelectElement block={block} context={context} index={index} surfaceRenderer={this} />;
	}

	external_select(block: UiKit.ExternalSelectElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return <ExternalSelectElement block={block} context={context} index={index} surfaceRenderer={this} />;
	}

	multi_external_select(block: UiKit.MultiExternalSelectElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return <MultiExternalSelectElement block={block} context={context} index={index} surfaceRenderer={this} />;
	}

	channels_select(block: UiKit.ChannelsSelectElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return <ChannelsSelectElement block={block} context={context} index={index} surfaceRenderer={this} />;
	}

	conversations_select(block: UiKit.ConversationsSelectElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return <ChannelsSelectElement block={block} context={context} index={index} surfaceRenderer={this} />;
	}

	multi_conversations_select(
		block: UiKit.MultiConversationsSelectElement,
		context: UiKit.BlockContext,
		index: number,
	): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return <MultiChannelsSelectElement block={block} context={context} index={index} surfaceRenderer={this} />;
	}

	multi_users_select(block: UiKit.MultiUsersSelectElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return <MultiUsersSelectElement block={block} context={context} index={index} surfaceRenderer={this} />;
	}

	multi_channels_select(block: UiKit.MultiChannelsSelectElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return <MultiChannelsSelectElement block={block} context={context} index={index} surfaceRenderer={this} />;
	}

	info_card(block: UiKit.InfoCardBlock, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context !== UiKit.BlockContext.BLOCK) {
			return null;
		}

		return (
			<AppIdProvider key={index} appId={block.appId}>
				<InfoCard block={block} context={context} index={index} surfaceRenderer={this} />
			</AppIdProvider>
		);
	}

	file_input(block: UiKit.FileInputElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return (
			<AppIdProvider key={block.actionId || index} appId={block.appId}>
				<FileInputElement block={block} context={context} index={index} surfaceRenderer={this} />
			</AppIdProvider>
		);
	}

	icon(block: UiKit.IconElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return <IconElement block={block} context={context} index={index} surfaceRenderer={this} />;
	}

	feedback_buttons(block: UiKit.FeedbackButtonsElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return (
			<AppIdProvider key={block.actionId || index} appId={block.appId}>
				<FeedbackButtonsElement block={block} context={context} index={index} surfaceRenderer={this} />
			</AppIdProvider>
		);
	}

	icon_button(block: UiKit.IconButtonElement, context: UiKit.BlockContext, index: number): ReactElement<any> | null {
		if (context === UiKit.BlockContext.BLOCK) {
			return null;
		}

		return (
			<AppIdProvider key={block.actionId || index} appId={block.appId}>
				<IconButtonElement block={block} context={context} index={index} surfaceRenderer={this} />
			</AppIdProvider>
		);
	}
}
