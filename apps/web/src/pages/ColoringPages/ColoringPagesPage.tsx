import { Icon } from '../../components/ui/Icon';
import { FISH_TEMPLATES } from '../../lib/image-processing/fishTemplateRegistry';
import { countPrint } from '../../lib/visit-counts';
import { ColoringLayout } from './ColoringLayout';
import { PageGrid } from './PageGrid';
import { t } from '../../i18n';
import { printedPage } from '../../lib/printed-page';

export function ColoringPagesPage() {
  return (
    <ColoringLayout title={t('Free sea animal coloring pages')}>
      <h1>{t('Free sea animal coloring pages')}</h1>
      <p className="coloring__lead">
        {t('Print one and color it. Then scan it with your phone and watch it swim.')}
      </p>
      <PageGrid />
      <a
        className="ui-button ui-button--secondary"
        href={printedPage('all')}
        download="drawarium-coloring-pages.pdf"
        onClick={countPrint}
      >
        <Icon name="download" />
        {t('Download all {count} as one PDF', { count: FISH_TEMPLATES.length })}
      </a>
      <p className="coloring__note">
        {t("Free to print for home, school and parties. You don't need an account.")}
      </p>
    </ColoringLayout>
  );
}
