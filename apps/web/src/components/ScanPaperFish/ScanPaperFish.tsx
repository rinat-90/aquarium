import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { useNavigate } from 'react-router';

import { AQUARIUM_CAPACITY, createFish } from '../../lib/create-fish';
import { FISH_NAME_MAX_LENGTH } from '../../lib/fish-name';
import { fishApi } from '../../lib/aquarium-api';
import { reportError } from '../../lib/report-error';

import { cutOutDrawing } from '../../lib/image-processing/cutOutDrawing';
import {
  detectFishOrientation,
  type FishOrientation,
} from '../../lib/image-processing/detectFishOrientation';
import { PhotoProblem } from '../../lib/image-processing/photoProblem';
import { flipFishImage } from '../../lib/image-processing/flipFishImage';

import { GuidedFishCamera } from './GuidedFishCamera';
import { FishTemplateSelector } from './FishTemplateSelector';
import {
  getFishTemplateAssets,
  type FishTemplateId,
} from '../../lib/image-processing/fishTemplateRegistry';
import type { FirstFish } from '../../lib/first-fish';
import { processFishTemplate } from '../../lib/image-processing/processFishTemplate';
import { ArtistField } from '../ArtistField/ArtistField';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import './ScanPaperFish.css';
import { enhanceScannedFish } from '../../lib/image-processing/enhanceScannedFish';
import { errorText, msg, t } from '../../i18n';

type ScanPaperFishProps = {
  /** The coloring page in the photo, when it is known already. */
  page?: FishTemplateId | null;
} & (
  | { aquariumId: string; onSaved?: () => void; onFish?: never }
  // Before there is an account, the fish goes back to the page that asked for it.
  | { onFish: (fish: FirstFish) => Promise<void>; aquariumId?: never; onSaved?: never }
);

export function ScanPaperFish({ aquariumId, onSaved, onFish, page = null }: ScanPaperFishProps) {
  const navigate = useNavigate();

  const inputRef = useRef<HTMLInputElement>(null);
  const savingRef = useRef(false);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [scanMode, setScanMode] = useState<'freehand' | 'template'>(page ? 'template' : 'freehand');
  const [selectedTemplate, setSelectedTemplate] = useState<FishTemplateId | null>(page);
  const [isDragging, setIsDragging] = useState(false);

  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [processedImage, setProcessedImage] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [artist, setArtist] = useState('');
  const [fishSize, setFishSize] = useState(1);
  const [colorBoost, setColorBoost] = useState(1.35);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [orientation, setOrientation] = useState<FishOrientation>('right');

  const [isProcessing, setIsProcessing] = useState(false);
  const [isFlipping, setIsFlipping] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (imageUrl) {
        URL.revokeObjectURL(imageUrl);
      }
    };
  }, [imageUrl]);

  useEffect(() => {
    if (!processedImage) {
      setPreviewImage(null);
      return;
    }
    let cancelled = false;
    enhanceScannedFish(processedImage, colorBoost)
      .then((image) => {
        if (!cancelled) setPreviewImage(image);
      })
      .catch(() => {
        if (!cancelled) setPreviewImage(processedImage);
      });
    return () => {
      cancelled = true;
    };
  }, [processedImage, colorBoost]);

  // Both camera methods use the same processing pipeline.
  const processPhoto = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError(t('Please select an image.'));
      return;
    }

    if (scanMode === 'template' && !selectedTemplate) {
      setError(t('Choose a coloring page first.'));
      return;
    }
    setError(null);
    setSaveError(null);
    setProcessedImage(null);
    setIsProcessing(true);

    const url = URL.createObjectURL(file);
    setImageUrl(url);

    try {
      if (scanMode === 'template' && selectedTemplate) {
        const templateResult = await processFishTemplate(file, selectedTemplate);
        // The animals on the coloring pages all look left.
        setOrientation('left');
        setProcessedImage(templateResult);
        return;
      }
      const silhouetteResult = await cutOutDrawing(file);

      const detectedOrientation = await detectFishOrientation(silhouetteResult);

      setOrientation(detectedOrientation);
      setProcessedImage(silhouetteResult);
    } catch (err) {
      console.error('[ScanPaperFish] Processing failed:', err);
      if (err instanceof PhotoProblem) {
        setError(t(err.message));
      } else {
        reportError(err);
        setError(t("We couldn't read this photo. Try another one."));
      }
    } finally {
      setIsProcessing(false);
    }
  };

  // Native camera / photo picker fallback.
  const handlePhotoSelected = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';

    if (file) {
      void processPhoto(file);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (isProcessing || saving) return;
    const file = event.dataTransfer.files[0];
    if (file) void processPhoto(file);
  };

  // Guided browser camera.
  const handleGuidedCapture = (file: File) => {
    setCameraOpen(false);
    void processPhoto(file);
  };

  const handleAddToAquarium = async () => {
    if (!processedImage || savingRef.current || isProcessing || isFlipping) {
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setSaveError(null);

    try {
      const fish: FirstFish = {
        type: 'drawn',
        name,
        artist,
        image: previewImage ?? processedImage,
        size: fishSize,
        headDirection: orientation,
      };
      if (onFish) {
        await onFish(fish);
        return;
      }

      const items = await fishApi.list();

      const aquariumFish = items.filter((item) => item.aquariumId === aquariumId);

      const usedCapacity = aquariumFish.reduce((total, item) => total + item.size * item.size, 0);

      if (usedCapacity + fishSize * fishSize > AQUARIUM_CAPACITY + 0.0001) {
        throw new Error(msg('Not enough space in this aquarium.'));
      }

      await createFish(aquariumId, fish, aquariumFish.length);

      if (onSaved) {
        onSaved();
      } else {
        navigate(`/aquariums/${encodeURIComponent(aquariumId)}`);
      }
    } catch (err) {
      setSaveError(errorText(err, t('Failed to add fish to aquarium.')));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleFlip = async () => {
    if (!processedImage || isFlipping || savingRef.current) {
      return;
    }

    setIsFlipping(true);
    setSaveError(null);

    try {
      const flipped = await flipFishImage(processedImage);

      setProcessedImage(flipped);

      setOrientation((current) => (current === 'left' ? 'right' : 'left'));
    } catch (err) {
      setSaveError(errorText(err, t('Failed to flip fish.')));
    } finally {
      setIsFlipping(false);
    }
  };

  const busy = isProcessing || saving;

  return (
    <div className="scan">
      {!page && (
        <div
          className="scan__choice ui-segments"
          role="group"
          aria-label={t('What are you scanning?')}
        >
          <button
            type="button"
            aria-pressed={scanMode === 'freehand'}
            disabled={busy}
            onClick={() => {
              setScanMode('freehand');
              setProcessedImage(null);
              setError(null);
            }}
          >
            {t('My own drawing')}
          </button>
          <button
            type="button"
            aria-pressed={scanMode === 'template'}
            disabled={busy}
            onClick={() => {
              setScanMode('template');
              setProcessedImage(null);
              setError(null);
            }}
          >
            {t('A coloring page')}
          </button>
        </div>
      )}

      {scanMode === 'template' && !page && (
        <FishTemplateSelector
          selected={selectedTemplate}
          onSelect={(id) => {
            setSelectedTemplate(id);
            setProcessedImage(null);
            setError(null);
          }}
        />
      )}

      {cameraOpen && (
        <GuidedFishCamera
          onCapture={handleGuidedCapture}
          onClose={() => setCameraOpen(false)}
          mode={scanMode}
          selectedTemplate={selectedTemplate}
        />
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={handlePhotoSelected}
        hidden
        aria-label={t('Choose a fish drawing photo')}
      />

      {!processedImage && (
        <div
          className={`scan__source${isDragging ? ' is-dragging' : ''}`}
          onDragOver={(event) => {
            event.preventDefault();
            if (!busy) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
        >
          <img
            className={page && !imageUrl ? 'scan__sheet' : undefined}
            src={imageUrl ?? (page ? getFishTemplateAssets(page).page : '/scenes/make-scan.webp')}
            alt={imageUrl ? t('Your photo') : ''}
          />
          <div className="scan__start">
            {isProcessing ? (
              <p role="status">{t('Cutting your fish out of the paper…')}</p>
            ) : (
              <>
                <p>
                  {scanMode === 'template'
                    ? t('Keep the whole page in the picture.')
                    : t('Keep the whole sheet in the picture. Good light works best.')}
                </p>
                {error && (
                  <p className="ui-error" role="alert">
                    {error}
                  </p>
                )}
                <Button
                  onClick={() => setCameraOpen(true)}
                  disabled={(scanMode === 'template' && !selectedTemplate) || busy}
                >
                  <Icon name="camera" />
                  {t('Use the camera')}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => inputRef.current?.click()}
                  disabled={busy}
                >
                  <Icon name="upload" />
                  {t('Choose a photo')}
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      {processedImage && (
        <div className="scan__result">
          <div className="scan__fish">
            <img src={previewImage ?? processedImage} alt={t('Your fish, cut out of the paper')} />
          </div>

          <div className="scan__details">
            <div className="scan__facing">
              <span>
                {orientation === 'left' ? t('It looks to the left') : t('It looks to the right')}
              </span>
              <Button
                variant="secondary"
                onClick={() => void handleFlip()}
                disabled={isFlipping || busy}
              >
                <Icon name="flip" size={18} />
                {isFlipping ? t('Flipping…') : t('Flip')}
              </Button>
            </div>
            <label htmlFor="scan-fish-color">
              {t('Color strength')} <span>{Math.round(colorBoost * 100)}%</span>
            </label>
            <input
              id="scan-fish-color"
              type="range"
              min="1"
              max="2"
              step="0.1"
              value={colorBoost}
              onChange={(event) => setColorBoost(Number(event.target.value))}
              disabled={saving}
            />
            <label htmlFor="scan-fish-size">
              {t('Size')} <span>{Math.round(fishSize * 100)}%</span>
            </label>
            <input
              id="scan-fish-size"
              type="range"
              min="0.8"
              max="1.4"
              step="0.1"
              value={fishSize}
              onChange={(event) => setFishSize(Number(event.target.value))}
              disabled={saving}
            />
            <label htmlFor="scan-fish-name">
              {t('Name')} <span>{t('(optional)')}</span>
            </label>
            <input
              id="scan-fish-name"
              className="ui-input"
              value={name}
              maxLength={FISH_NAME_MAX_LENGTH}
              autoComplete="off"
              placeholder={t('Bubbles##fish name')}
              onChange={(event) => setName(event.target.value)}
              disabled={saving}
            />
            <ArtistField value={artist} onChange={setArtist} disabled={saving} />

            {(error ?? saveError) && (
              <p className="ui-error" role="alert">
                {error ?? saveError}
              </p>
            )}

            <Button
              onClick={() => void handleAddToAquarium()}
              disabled={saving || isFlipping || isProcessing}
            >
              {onFish ? t('Watch it swim') : saving ? t('Adding…') : t('Add to aquarium')}
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setProcessedImage(null);
                setError(null);
                setSaveError(null);
              }}
            >
              {t('Try another photo')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
