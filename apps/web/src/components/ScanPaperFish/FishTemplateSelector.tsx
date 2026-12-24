import {
  FISH_TEMPLATES,
  getFishTemplateAssets,
  type FishTemplateId,
} from '../../lib/image-processing/fishTemplateRegistry';
import { Icon } from '../ui/Icon';

type Props = {
  selected: FishTemplateId | null;
  onSelect: (id: FishTemplateId) => void;
};

export function FishTemplateSelector({ selected, onSelect }: Props) {
  return (
    <section>
      <p className="scan__hint">Print a page, color it, then choose it here and scan it.</p>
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
                {fish.name}
              </button>
              <a
                href={assets.pdf}
                download={`drawarium-${fish.id}.pdf`}
                aria-label={`Download the ${fish.name} coloring page`}
              >
                <Icon name="download" size={16} />
                Download
              </a>
            </div>
          );
        })}
      </div>
    </section>
  );
}
