/* oxlint-disable new-cap */
import {
	Message,
	MessageLeftContainer,
	MessageContainer,
	MessageHeader,
	MessageNameContainer,
	MessageName,
	MessageUsername,
	MessageRole,
	MessageTimestamp,
	MessageBody,
	MessageToolbarWrapper,
	MessageToolbar,
	MessageToolbarItem,
	Avatar,
} from '@rocket.chat/fuselage';
import type * as UiKit from '@rocket.chat/ui-kit';
import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import { UiKitContext, UiKitMessage } from '../index.js';
import * as payloads from './payloads/index.js';

type StoryArgs = { blocks: readonly UiKit.LayoutBlock[]; errors: Record<string, string> };

export default {
	argTypes: {
		blocks: { control: 'object' },
	},
	render: ({ blocks, errors }) => (
		<Message clickable>
			<MessageLeftContainer>
				<Avatar
					url='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC
              4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMj
              IyMjIyMjIyMjIyMjIyMjL/wAARCAAoACgDASIAAhEBAxEB/8QAGwAAAgIDAQAAAAAAAAAAAAAAAAcEBgIDBQj/xAAuEAACAQQAAwcEAQUAAA
              AAAAABAgMABAUREiExBhMUIkFRYQcWcYGhFTJSgpH/xAAYAQADAQEAAAAAAAAAAAAAAAACAwQBAP/EAB4RAAIBBQEBAQAAAAAAAAAAAAABAg
              MREiExE0HR/9oADAMBAAIRAxEAPwBuXuIkhBuMe5ib/AHQP49q4L3mLitryTLTSpOiHQI5k/HzXa/qbFOEudVTu1dumWvcTaNCZYZ7vU6g6L
              xqjOU/24dfs1Ouh9FnkMpd3Reeyx83hAxZZEhkdV9/MBrX71WGPvJcqrJBGveKATtuXXqNU0pu02bTHXD/AGvJAluyxxRd6F4x00o+NdKoVr
              jbzJdvVe1t5cVLc2ck8qjnohgpPtz2v7G6JtPQ2VJwjlcw+37mchpnK6GtIuv5NFWeTsLNPvxWTvpfjvOEfwKKzEVkSct2vscS/BIzSN0YRk
              eX81UpPqO8masJETu7OOccY4dswYFQeftv096XV5knuJGdm2T1+agvMXj8jEaHX905QihabvcbuS7X566mLWLwSY8PuRnk/u4eZ0deTl71Ef
              6hY+0yM88TzeNZY4luYwpVYyduOfrvhPTnr0pXSX9y5mCsyJMdyxxvwq599em+taItqCSNc90ChvZRUruUcT0JiO18Elpk7t8v41LWzacxkB
              SuvjQ/FFJayjDWrCTepAQ2vUH0oo/Jk3ovpwJJeVCP5CN+lFFaaMqy+nAyuChvrTI2kN9JAsi2ZOy4IBHMnkSCP+iqBexSWdxLazoUljJVlP
              UH2oorkV10pRc7b1zXb/hZOzuJvM86QWEXeELxOzHSIPcmiiiunVlF2RNTpRkrs//Z'
					size='x36'
				/>
			</MessageLeftContainer>
			<MessageContainer>
				<MessageHeader>
					<MessageNameContainer>
						<MessageName>Haylie George</MessageName>
						<MessageUsername>@haylie.george</MessageUsername>
					</MessageNameContainer>
					<MessageRole>Admin</MessageRole>
					<MessageRole>User</MessageRole>
					<MessageRole>Owner</MessageRole>
					<MessageTimestamp>12:00 PM</MessageTimestamp>
				</MessageHeader>
				<MessageBody>
					<UiKitContext.Provider
						value={{
							action: action('action'),
							updateState: action('updateState'),
							values: {},
							errors,
						}}
					>
						{UiKitMessage(blocks)}
					</UiKitContext.Provider>
				</MessageBody>
			</MessageContainer>
			<MessageToolbarWrapper visible>
				<MessageToolbar>
					<MessageToolbarItem icon='quote' />
					<MessageToolbarItem icon='clock' />
					<MessageToolbarItem icon='thread' />
				</MessageToolbar>
			</MessageToolbarWrapper>
		</Message>
	),
} satisfies Meta<StoryArgs>;

const createStory = (blocks: readonly UiKit.LayoutBlock[]): StoryObj<StoryArgs> => ({
	args: {
		blocks,
		errors: {},
	},
});

export const Divider = createStory(payloads.divider);

export const Header = createStory(payloads.header);

export const Markdown = createStory(payloads.markdown);

export const RichText = createStory(payloads.richText);
export const RichTextElements = createStory(payloads.richTextElements);

export const SectionWithPlainText = createStory(payloads.sectionWithPlainText);

export const SectionWithMrkdwn = createStory(payloads.sectionWithMrkdwn);

export const SectionWithTextFields = createStory(payloads.sectionWithTextFields);

export const SectionWithButtonAccessory = createStory(payloads.sectionWithButtonAccessory);

export const SectionWithImageAccessory = createStory(payloads.sectionWithImageAccessory);

export const SectionWithOverflowMenuAccessory = createStory(payloads.sectionWithOverflowMenuAccessory);

export const SectionWithDatePickerAccessory = createStory(payloads.sectionWithDatePickerAccessory);

export const SectionWithRadioButtonAccessory = createStory(payloads.sectionWithRadioButtonAccessory);

export const ImageWithTitle = createStory(payloads.imageWithTitle);

export const ImageWithoutTitle = createStory(payloads.imageWithoutTitle);

export const ActionsWithAllSelects = createStory(payloads.actionsWithAllSelects);

export const ActionsWithFilteredConversationsSelect = createStory(payloads.actionsWithFilteredConversationsSelect);

export const ActionsWithInitializedSelects = createStory(payloads.actionsWithInitializedSelects);

export const ActionsWithButton = createStory(payloads.actionsWithButton);

export const ActionsWithButtonAsLink = createStory(payloads.actionsWithButtonAsLink);

export const ActionsWithDatePicker = createStory(payloads.actionsWithDatePicker);

export const ContextWithPlainText = createStory(payloads.contextWithPlainText);

export const ContextWithMrkdwn = createStory(payloads.contextWithMrkdwn);

export const ContextWithTextAndImages = createStory(payloads.contextWithTextAndImages);

export const Conditional = createStory(payloads.conditional);

export const Preview = createStory(payloads.preview);
export const PreviewWithExternalUrl = createStory(payloads.previewWithExternalUrl);

export const InfoCard = createStory(payloads.infoCard);
export const InfoCardMultiple = createStory(payloads.infoCardMultiple);
export const InfoCardMultipleIcons = createStory(payloads.infoCardMultipleIcons);

export const Alert = createStory(payloads.alert);

export const Card = createStory(payloads.card);

export const Carousel = createStory(payloads.carousel);

export const Container = createStory(payloads.container);

export const ContainerCollapsed = createStory(payloads.containerCollapsed);

export const ContainerWithHeaderDivider = createStory(payloads.containerWithHeaderDivider);

export const LayoutThreeColumns = createStory(payloads.layoutThreeColumns);

export const LayoutWithGridLines = createStory(payloads.layoutWithGridLines);

export const DataTable = createStory(payloads.dataTable);

export const DataVisualizationPie = createStory(payloads.dataVisualizationPie);

export const DataVisualizationBar = createStory(payloads.dataVisualizationBar);

export const DataVisualizationArea = createStory(payloads.dataVisualizationArea);

export const DataVisualizationLine = createStory(payloads.dataVisualizationLine);

export const File = createStory(payloads.file);

export const Table = createStory(payloads.table);

export const Video = createStory(payloads.video);

export const ContextActions = createStory(payloads.contextActions);

export const ContextActionsWithFeedback = createStory(payloads.contextActionsWithFeedback);

export const TaskCard = createStory(payloads.taskCard);

export const Plan = createStory(payloads.plan);
