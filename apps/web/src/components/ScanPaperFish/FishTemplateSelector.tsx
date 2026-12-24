import {
  FISH_TEMPLATES,
  getFishTemplateAssets,
  type FishTemplateId,
} from '../../lib/image-processing/fishTemplateRegistry';
import { Icon } from '../ui/Icon';
import { t } from '../../i18n';
import { printedPage } from '../../lib/printed-page';

type Props = {
  selected: FishTemplateId | null;
  onSelect: (id: FishTemplateId) => void;
};

export function FishTemplateSelector({ selected, onSelect }: Props) {
  return (
    <section>
      <p className="scan__hint">{t('Print a page, color it, then choose it here and scan it.')}</p>
      <div className="scan__pages">
        {FISH_TEMPLATES.map((fish) => {
          const assets = getFishTemplateAssets(fish.id);
          return (
            <div key={fish.id}>
              <button
                type="button"
                className="scan__page"
                onClick={() => onSelect(fish.id)}
                aria-pressed={selected === fish.id}
              >
                <img src={assets.page} alt="" />
                {t(fish.name)}
              </button>
              <a
                href={printedPage(fish.id)}
                download={`drawarium-${fish.id}.pdf`}
                aria-label={t('Download the {name} coloring page', { name: t(fish.name) })}
              >
                <Icon name="download" size={16} />
                {t('Download')}
              </a>
            </div>
          );
        })}
      </div>
    </section>
  );
}
