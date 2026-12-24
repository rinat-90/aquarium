import { QRCodeSVG } from 'qrcode.react';
import {
  findFishTemplate,
  getFishTemplateAssets,
  type FishTemplateId,
} from '../../lib/image-processing/fishTemplateRegistry';
import { t } from '../../i18n';

/**
 * The sheet as it is printed. Only black on white: the scanner finds the animal
 * by its colors, so nothing else on the paper may have any.
 */
export function ColoringSheet({ id }: { id: FishTemplateId }) {
  const name = findFishTemplate(id)?.name ?? '';
  return (
    <div className="coloring__sheet">
      <p className="coloring__name">{t('Name')}</p>
      <img
        src={getFishTemplateAssets(id).page}
        alt={t('{name} to color in', { name: t(name) })}
        width={1000}
        height={1000}
      />
      <div className="coloring__code">
        {/* On paper for years, so always the real address, wherever it was printed from. */}
        <QRCodeSVG value={`https://drawarium.app/coloring-pages/${id}/scan`} level="M" />
        <p>
          <strong>{t('Make it swim')}</strong>
          {t('Color it, scan this code with a phone and take a photo of the page.')}
          <span>drawarium.app</span>
        </p>
      </div>
    </div>
  );
}
