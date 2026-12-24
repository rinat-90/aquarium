import { Link } from 'react-router';
import {
  FISH_TEMPLATES,
  getFishTemplateAssets,
  type FishTemplateId,
} from '../../lib/image-processing/fishTemplateRegistry';
import { t } from '../../i18n';

/** The coloring pages as sheets of paper. */
export function PageGrid({ except }: { except?: FishTemplateId }) {
  return (
    <ul className={`coloring__grid${except ? '' : ' coloring__grid--all'}`}>
      {FISH_TEMPLATES.filter((page) => page.id !== except).map((page) => (
        <li key={page.id}>
          <Link to={`/coloring-pages/${page.id}`}>
            <img
              className="coloring__paper"
              src={getFishTemplateAssets(page.id).page}
              alt=""
              width={1000}
              height={1000}
            />
            {t(page.name)}
          </Link>
        </li>
      ))}
    </ul>
  );
}
