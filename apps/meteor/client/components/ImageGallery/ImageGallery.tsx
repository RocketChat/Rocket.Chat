import { FocusScope } from '@react-aria/focus';
import type { IUpload } from '@rocket.chat/core-typings';
import { css } from '@rocket.chat/css-in-js';
import { Box, ButtonGroup, IconButton, Palette, PaletteStyleTag, Throbber, spacing } from '@rocket.chat/fuselage';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Navigation, Zoom, Keyboard, A11y } from 'swiper/modules/index.mjs';
import type { SwiperClass, SwiperRef } from 'swiper/react';
import { Swiper, SwiperSlide } from 'swiper/swiper-react.mjs';

import 'swiper/swiper.css';
import 'swiper/modules/zoom.css';

import { usePreventPropagation } from '../../hooks/usePreventPropagation';

const swiperStyle = css`
	.swiper {
		width: 100%;
		height: 100%;
	}
	.swiper-container {
		position: absolute;
		z-index: 99;
		top: 0;

		overflow: hidden;

		width: 100%;
		height: 100%;

		background-color: var(--rcx-color-surface-overlay, rgba(0, 0, 0, 0.6));
	}

	.swiper-slide {
		padding: ${spacing('x144')} ${spacing('x60')} ${spacing('x96')};
	}

	.rcx-swiper-prev-button,
	.rcx-swiper-next-button {
		position: absolute;
		z-index: 10;
		top: 50%;

		cursor: pointer;
	}

	.rcx-swiper-prev-button.swiper-button-disabled,
	.rcx-swiper-next-button.swiper-button-disabled {
		cursor: auto;
		pointer-events: none;

		opacity: 0.35;
	}

	.rcx-swiper-prev-button.swiper-button-hidden,
	.rcx-swiper-next-button.swiper-button-hidden {
		cursor: auto;
		pointer-events: none;

		opacity: 0;
	}

	.rcx-swiper-prev-button,
	.swiper-rtl .rcx-swiper-next-button {
		right: auto;
		left: 10px;
	}

	.rcx-swiper-next-button,
	.swiper-rtl .rcx-swiper-prev-button {
		right: 10px;
		left: auto;
	}

	.rcx-lazy-preloader {
		position: absolute;
		z-index: -1;
		left: 50%;
		top: 50%;

		transform: translate(-50%, -50%);

		color: ${Palette.text['font-pure-white']};
	}

	.rcx-swiper-controls {
		position: absolute;
		top: 0;
		right: 0;
		padding: 10px;
		z-index: 2;

		width: 100%;
		display: flex;
		justify-content: flex-end;
		background-color: ${Palette.surface['surface-sidebar']};
	}
`;

type ImageGalleryProps = {
	/** The images in the order they are shown, left to right. */
	images: Pick<IUpload, '_id' | 'path' | 'url' | 'description'>[];
	/** The image shown first; the last one when it is not given. */
	initialImageId?: string;
	onClose: () => void;
	/** Called on reaching the first image; images it loads are prepended. */
	loadPrevious?: () => void;
	/** Called on reaching the last image; images it loads are appended. */
	loadNext?: () => void;
};

export const ImageGallery = ({ images, initialImageId, onClose, loadPrevious, loadNext }: ImageGalleryProps) => {
	const { t } = useTranslation();
	const swiperRef = useRef<SwiperRef>(null);
	const [, setSwiperInst] = useState<SwiperClass>();
	const [zoomScale, setZoomScale] = useState(1);
	const firstImageIdRef = useRef(images[0]?._id);

	const handleZoom = (ratio: number) => {
		if (swiperRef.current?.swiper.zoom) {
			const { scale, in: zoomIn } = swiperRef.current.swiper.zoom;
			setZoomScale(scale + ratio);
			return zoomIn(scale + ratio);
		}
	};

	const handleZoomIn = () => handleZoom(1);
	const handleZoomOut = () => handleZoom(-1);
	const handleResize = () => handleZoom(-(zoomScale - 1));

	const preventPropagation = usePreventPropagation();

	const initialIndex = images.findIndex(({ _id }) => _id === initialImageId);

	return createPortal(
		<>
			<PaletteStyleTag theme='dark' selector='.swiper-container.image-gallery' tagId='image-gallery-palette' />
			<FocusScope contain autoFocus>
				<Box role='dialog' aria-modal='true' aria-label={t('Image_gallery')} className={swiperStyle}>
					<div role='presentation' className='swiper-container image-gallery' onClick={onClose}>
						<ButtonGroup role='toolbar' className='rcx-swiper-controls' onClick={preventPropagation}>
							{zoomScale !== 1 && (
								<IconButton
									name='resize'
									size='small'
									icon='arrow-collapse'
									title={t('Resize')}
									variant='secondary'
									onClick={handleResize}
								/>
							)}
							<IconButton
								name='zoom-out'
								size='small'
								icon='h-bar'
								title={t('Zoom_out')}
								onClick={handleZoomOut}
								variant='secondary'
								disabled={zoomScale === 1}
							/>
							<IconButton name='zoom-in' size='small' icon='plus' title={t('Zoom_in')} variant='secondary' onClick={handleZoomIn} />
							<IconButton
								name='close'
								size='small'
								icon='cross'
								aria-label={t('Close_gallery')}
								className='rcx-swiper-close-button'
								variant='secondary'
								onClick={onClose}
							/>
						</ButtonGroup>
						<IconButton
							icon='chevron-left'
							aria-label={t('Previous_image')}
							className='rcx-swiper-prev-button'
							variant='secondary'
							onClick={preventPropagation}
						/>
						<IconButton
							icon='chevron-right'
							aria-label={t('Next_image')}
							className='rcx-swiper-next-button'
							variant='secondary'
							onClick={preventPropagation}
						/>
						<Swiper
							ref={swiperRef}
							navigation={{
								nextEl: '.rcx-swiper-next-button',
								prevEl: '.rcx-swiper-prev-button',
							}}
							keyboard
							zoom={{ toggle: false }}
							lazyPreloaderClass='rcx-lazy-preloader'
							runCallbacksOnInit
							onKeyPress={(_: SwiperClass, keyCode: string) => String(keyCode) === '27' && onClose()}
							modules={[Navigation, Zoom, Keyboard, A11y]}
							onInit={(swiper: SwiperClass) => setSwiperInst(swiper)}
							onSlidesGridLengthChange={(swiper: SwiperClass) => {
								// Keep the current image in view when older images are prepended
								const prependedCount = images.findIndex(({ _id }) => _id === firstImageIdRef.current);
								firstImageIdRef.current = images[0]?._id;
								if (prependedCount > 0) {
									swiper.slideTo(swiper.activeIndex + prependedCount, 0, false);
								}
							}}
							onReachBeginning={loadPrevious}
							onReachEnd={loadNext}
							initialSlide={initialIndex === -1 ? images.length - 1 : initialIndex}
						>
							{images.map(({ _id, path, url, name, description }) => (
								<SwiperSlide key={_id}>
									<div className='swiper-zoom-container'>
										{/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/click-events-have-key-events */}
										<img
											src={path || url}
											loading='lazy'
											alt={description || ''}
											data-qa-zoom-scale={zoomScale}
											onClick={preventPropagation}
										/>
										<div className='rcx-lazy-preloader'>
											<Throbber inheritColor />
										</div>
									</div>
									{name && (
										<Box
											display='flex'
											justifyContent='center'
											color='font-pure-white'
											fontScale='p2'
											pbs={8}
											withTruncatedText
											onClick={preventPropagation}
										>
											{name}
										</Box>
									)}
								</SwiperSlide>
							))}
						</Swiper>
					</div>
				</Box>
			</FocusScope>
		</>,
		document.body,
	);
};
