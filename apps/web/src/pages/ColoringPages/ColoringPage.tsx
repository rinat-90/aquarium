import { Link, useParams } from 'react-router';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import {
  findFishTemplate,
  getFishTemplateAssets,
} from '../../lib/image-processing/fishTemplateRegistry';
import { inPhoneApp, printInApp, saveInApp } from '../../lib/phone-app';
import { countPrint } from '../../lib/visit-counts';
import { ErrorPage } from '../ErrorPage/ErrorPage';
import { ColoringLayout } from './ColoringLayout';
import { ColoringSheet } from './ColoringSheet';
import { PageGrid } from './PageGrid';

export function ColoringPage() {
  const page = findFishTemplate(useParams().id);
  if (!page) return <ErrorPage notFound />;
  const title = `${page.name} coloring page`;
  const { pdf } = getFishTemplateAssets(page.id);
  const pdfName = `drawarium-${page.id}.pdf`;

  return (
    <ColoringLayout title={title}>
      <div className="coloring__one">
        <ColoringSheet key={page.id} id={page.id} />
        <div className="coloring__words">
          <h1>{title}</h1>
          <p>{page.about} Yours can be any color you like.</p>
          <div className="coloring__actions">
            <Button
              onClick={() => {
                countPrint();
                if (inPhoneApp()) void printInApp(pdf).catch(() => undefined);
                else window.print();
              }}
            >
              Print it
            </Button>
            <a
              className="ui-button ui-button--secondary"
              href={pdf}
              download={pdfName}
              onClick={(event) => {
                countPrint();
                if (!inPhoneApp()) return;
                event.preventDefault();
                void saveInApp(pdf, pdfName).catch(() => undefined);
              }}
            >
              <Icon name="download" />
              Download PDF
            </a>
          </div>
          <h2>Already colored it?</h2>
          <p>Take a photo. The paper disappears and your {page.name.toLowerCase()} swims.</p>
          <Link className="ui-button ui-button--secondary" to={`/coloring-pages/${page.id}/scan`}>
            <Icon name="camera" />
            Scan your page
          </Link>
          <h2>No printer?</h2>
          <Link className="ui-button ui-button--secondary" to={`/coloring-pages/${page.id}/color`}>
            <Icon name="brush" />
            Color it on the screen
          </Link>
        </div>
      </div>
      <section className="coloring__more">
        <h2>More to color</h2>
        <PageGrid except={page.id} />
      </section>
    </ColoringLayout>
  );
}
