import { Link, useParams } from 'react-router';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { findFishTemplate } from '../../lib/image-processing/fishTemplateRegistry';
import { countPrint } from '../../lib/visit-counts';
import { ErrorPage } from '../ErrorPage/ErrorPage';
import { ColoringLayout } from './ColoringLayout';
import { ColoringSheet } from './ColoringSheet';
import { PageGrid } from './PageGrid';
import { t } from '../../i18n';
import { printedPage } from '../../lib/printed-page';

export function ColoringPage() {
  const page = findFishTemplate(useParams().id);
  if (!page) return <ErrorPage notFound />;
  const names = { name: t(page.name), animal: t(page.name).toLowerCase() };
  const title = t('{name} coloring page', names);

  return (
    <ColoringLayout title={title}>
      <div className="coloring__one">
        <ColoringSheet key={page.id} id={page.id} />
        <div className="coloring__words">
          <h1>{title}</h1>
          <p>
            {t(page.about)} {t('Yours can be any color you like.')}
          </p>
          <div className="coloring__actions">
            <Button
              onClick={() => {
                countPrint();
                window.print();
              }}
            >
              {t('Print it')}
            </Button>
            <a
              className="ui-button ui-button--secondary"
              href={printedPage(page.id)}
              download={`drawarium-${page.id}.pdf`}
              onClick={countPrint}
            >
              <Icon name="download" />
              {t('Download PDF')}
            </a>
          </div>
          <h2>{t('Already colored it?')}</h2>
          <p>{t('Take a photo. The paper disappears and your {animal} swims.', names)}</p>
          <Link className="ui-button ui-button--secondary" to={`/coloring-pages/${page.id}/scan`}>
            <Icon name="camera" />
            {t('Scan your page')}
          </Link>
          <h2>{t('No printer?')}</h2>
          <Link className="ui-button ui-button--secondary" to={`/coloring-pages/${page.id}/color`}>
            <Icon name="brush" />
            {t('Color it on the screen')}
          </Link>
        </div>
      </div>
      <section className="coloring__more">
        <h2>{t('More to color')}</h2>
        <PageGrid except={page.id} />
      </section>
    </ColoringLayout>
  );
}
