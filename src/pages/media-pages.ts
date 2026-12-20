// Both editors share their data entry. Load only the chosen editor, keeping
// the dependency lists out of the initial bundle and starting queries before render.
export { imagesData, videosData } from '@/pages/media-route-data'
export const loadImages = () => import('@/pages/images/images-page')
export const loadVideos = () => import('@/pages/videos/videos-page')
