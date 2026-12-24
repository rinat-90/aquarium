import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { ScanPaperFish } from '../../components/ScanPaperFish/ScanPaperFish';
import { ScanSkeleton, StudioSkeleton } from '../../components/skeletons/PageSkeletons';
import { Icon } from '../../components/ui/Icon';
import '../../components/ui/ui.css';
import { aquariumApi } from '../../lib/aquarium-api';
import { authClient } from '../../lib/auth-client';
import { saveFirstFish, type FirstFish } from '../../lib/first-fish';
import { shrinkImage } from '../../lib/image-processing/shrinkImage';
import { findFishTemplate } from '../../lib/image-processing/fishTemplateRegistry';
import { lastUsedFirst } from '../../lib/last-used-first';
import { wasSignedIn } from '../../lib/signed-in-hint';
import { countStep } from '../../lib/visit-counts';
import { ErrorPage } from '../ErrorPage/ErrorPage';
import { TryDrawing } from '../LandingPage/TryDrawing';
import { msg, t } from '../../i18n';
import '../DrawFishPage/DrawFishPage.css';

type Props = { how: 'scan' | 'color' };

/** Turns a colored page into a fish. Anyone can, and it waits in the browser for an account. */
export function BringToLifePage({ how }: Props) {
  const page = findFishTemplate(useParams().id);
  const navigate = useNavigate();
  const { data: session, isPending } = authClient.useSession();
  const [expectSession] = useState(wasSignedIn);
  const [drawingError, setDrawingError] = useState<string | null>(null);

  if (!page) return <ErrorPage notFound />;
  if (session) return <ToOwnAquarium how={how} page={page.id} />;
  if (isPending && expectSession) return <Waiting how={how} />;

  const names = { name: t(page.name), animal: t(page.name).toLowerCase() };
  const back = () => navigate(`/coloring-pages/${page.id}`);
  const keep = async (fish: FirstFish) => {
    // A photo is much larger than the fish will ever be shown, and browsers keep little.
    const image = await shrinkImage(fish.image, 800);
    if (!saveFirstFish({ ...fish, image })) {
      throw new Error(
        msg('This browser is not letting us keep your fish. Try a normal, not private, window.'),
      );
    }
    countStep('fish');
    // The home page shows it swimming.
    navigate('/');
  };

  if (how === 'color') {
    return (
      <>
        <TryDrawing
          title={t('Color the {animal}', names)}
          startPage={page.id}
          onBack={back}
          onDone={(fish) => {
            keep(fish).catch((error: Error) => setDrawingError(error.message));
          }}
        />
        {drawingError && (
          <p className="ui-error fish-studio__error" role="alert">
            {drawingError}
          </p>
        )}
      </>
    );
  }

  return (
    <main className="fish-studio">
      <header className="ui-page-bar">
        <button type="button" className="ui-icon-button" onClick={back} aria-label={t('Back')}>
          <Icon name="back" />
        </button>
        <h1>{t('Scan your {animal}', names)}</h1>
      </header>
      <ScanPaperFish page={page.id} onFish={keep} />
    </main>
  );
}

function Waiting({ how }: Props) {
  return how === 'scan' ? <ScanSkeleton /> : <StudioSkeleton title={t('Color on the screen')} />;
}

/** Somebody with an account gets the same page in the app, for the aquarium used last. */
function ToOwnAquarium({ how, page }: Props & { page: string }) {
  const [aquariumId, setAquariumId] = useState<string | null>();

  useEffect(() => {
    let cancelled = false;
    aquariumApi
      .list()
      .then((aquariums) => {
        if (!cancelled) setAquariumId(lastUsedFirst(aquariums)[0]?.id ?? null);
      })
      .catch(() => {
        // The list of aquariums shows what is wrong and can try again.
        if (!cancelled) setAquariumId(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (aquariumId === undefined) return <Waiting how={how} />;
  if (aquariumId === null) return <Navigate to="/aquariums" replace />;
  const query = new URLSearchParams({ aquariumId, page });
  return <Navigate to={`/fish/create/${how === 'scan' ? 'scan' : 'draw'}?${query}`} replace />;
}
