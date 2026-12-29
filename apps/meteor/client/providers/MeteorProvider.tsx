import { ImageGalleryContext, MarkdownTextContext, ModalProvider, TooltipProvider } from '@rocket.chat/ui-client';
import type { ReactNode } from 'react';

import LazyImageGallery from '../components/LazyImageGallery';
import MarkdownText from '../components/MarkdownText';
import { OmnichannelRoomIconProvider } from '../components/RoomIcon/OmnichannelRoomIcon/provider/OmnichannelRoomIconProvider';
import ActionManagerProvider from './ActionManagerProvider';
import AuthenticationProvider from './AuthenticationProvider/AuthenticationProvider';
import AuthorizationProvider from './AuthorizationProvider';
import AvatarUrlProvider from './AvatarUrlProvider';
import ConnectionStatusProvider from './ConnectionStatusProvider';
import CustomSoundProvider from './CustomSoundProvider';
import { DeviceProvider } from './DeviceProvider/DeviceProvider';
import E2EEProvider from './E2EEProvider';
import E2EESearchProvider from './E2EESearchProvider';
import EmojiPickerProvider from './EmojiPickerProvider';
import LayoutProvider from './LayoutProvider';
import MatrixClientProvider from './MatrixClientProvider';
import MediaCallProvider from './MediaCallProvider';
import NotificationSoundsProvider from './NotificationSoundsProvider';
import OmnichannelProvider from './OmnichannelProvider';
import RouterProvider from './RouterProvider';
import ServerProvider from './ServerProvider';
import SessionProvider from './SessionProvider';
import SettingsProvider from './SettingsProvider';
import ToastMessagesProvider from './ToastMessagesProvider';
import TranslationProvider from './TranslationProvider';
import UserPresenceProvider from './UserPresenceProvider';
import UserProvider from './UserProvider';
import VideoConfProvider from './VideoConfProvider';

export type MeteorProviderProps = {
	children?: ReactNode;
};

const MeteorProvider = ({ children }: MeteorProviderProps) => (
	<ServerProvider>
		<MarkdownTextContext.Provider value={MarkdownText}>
			<ImageGalleryContext.Provider value={LazyImageGallery}>
				<RouterProvider>
					<MatrixClientProvider>
						<ModalProvider>
							<SettingsProvider>
								<TranslationProvider>
									<SessionProvider>
										<TooltipProvider>
											<ToastMessagesProvider>
												<AvatarUrlProvider>
													<ConnectionStatusProvider>
														<UserProvider>
															<LayoutProvider>
																<AuthenticationProvider>
																	<CustomSoundProvider>
																		<NotificationSoundsProvider>
																			<DeviceProvider>
																				<E2EEProvider>
																					<E2EESearchProvider>
																						<AuthorizationProvider>
																							<EmojiPickerProvider>
																								<OmnichannelRoomIconProvider>
																									<UserPresenceProvider>
																										<ActionManagerProvider>
																											<VideoConfProvider>
																												<MediaCallProvider>
																													<OmnichannelProvider>{children}</OmnichannelProvider>
																												</MediaCallProvider>
																											</VideoConfProvider>
																										</ActionManagerProvider>
																									</UserPresenceProvider>
																								</OmnichannelRoomIconProvider>
																							</EmojiPickerProvider>
																						</AuthorizationProvider>
																					</E2EESearchProvider>
																				</E2EEProvider>
																			</DeviceProvider>
																		</NotificationSoundsProvider>
																	</CustomSoundProvider>
																</AuthenticationProvider>
															</LayoutProvider>
														</UserProvider>
													</ConnectionStatusProvider>
												</AvatarUrlProvider>
											</ToastMessagesProvider>
										</TooltipProvider>
									</SessionProvider>
								</TranslationProvider>
							</SettingsProvider>
						</ModalProvider>
					</MatrixClientProvider>
				</RouterProvider>
			</ImageGalleryContext.Provider>
		</MarkdownTextContext.Provider>
	</ServerProvider>
);

export default MeteorProvider;
