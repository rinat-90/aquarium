import { useSearchParams, Link, Navigate, useNavigate } from 'react-router';
import { ScanPaperFish } from '../../components/ScanPaperFish/ScanPaperFish';
import { Icon } from '../../components/ui/Icon';
import '../../components/ui/ui.css';
import '../DrawFishPage/DrawFishPage.css';
import { findFishTemplate } from '../../lib/image-processing/fishTemplateRegistry';
import { finishFirstFish } from '../../lib/finish-first-fish';
import { t } from '../../i18n';

export function ScanFishPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const aquariumId = params.get('aquariumId');

  if (!aquariumId) {
    return <Navigate to="/fish/create" replace />;
  }

  return (
    <main className="fish-studio">
      <header className="ui-page-bar">
        <Link
          to={`/fish/create?aquariumId=${encodeURIComponent(aquariumId)}`}
          className="ui-icon-button"
          aria-label={t('Back')}
        >
          <Icon name="back" />
        </Link>
        <h1>{t('Scan a drawing')}</h1>
      </header>
      <ScanPaperFish
        aquariumId={aquariumId}
        page={findFishTemplate(params.get('page'))?.id}
        onSaved={() => {
          void finishFirstFish(aquariumId).then((path) => navigate(path, { replace: true }));
        }}
      />
    </main>
  );
}
