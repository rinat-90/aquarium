import { Icon } from '../../components/ui/Icon';
import { FISH_TEMPLATES } from '../../lib/image-processing/fishTemplateRegistry';
import { countPrint } from '../../lib/visit-counts';
import { ColoringLayout } from './ColoringLayout';
import { PageGrid } from './PageGrid';

export function ColoringPagesPage() {
  return (
    <ColoringLayout title="Free sea animal coloring pages">
      <h1>Free sea animal coloring pages</h1>
      <p className="coloring__lead">
        Print one and color it. Then scan it with your phone and watch it swim.
      </p>
      <PageGrid />
      <a
        className="ui-button ui-button--secondary"
        href="/fish-templates/print/all.pdf"
        download="drawarium-coloring-pages.pdf"
        onClick={countPrint}
      >
        <Icon name="download" />
        Download all {FISH_TEMPLATES.length} as one PDF
      </a>
      <p className="coloring__note">
        Free to print for home, school and parties. You don&apos;t need an account.
      </p>
    </ColoringLayout>
  );
}
