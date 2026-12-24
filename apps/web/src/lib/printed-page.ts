import { currentLanguage } from '../i18n';
import type { FishTemplateId } from './image-processing/fishTemplateRegistry';

/** The ready-to-print file of one coloring page, or of all of them. The words on it are translated. */
export const printedPage = (id: FishTemplateId | 'all') =>
  `/fish-templates/print/${currentLanguage() === 'ru' ? 'ru/' : ''}${id}.pdf`;
