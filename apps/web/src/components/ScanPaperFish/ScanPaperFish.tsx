import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { useNavigate } from 'react-router';

import { AQUARIUM_CAPACITY, createFish } from '../../lib/create-fish';
import { FISH_NAME_MAX_LENGTH } from '../../lib/fish-name';
import { fishApi } from '../../lib/aquarium-api';
import { inPhoneApp, takePhotoInApp } from '../../lib/phone-app';
import { reportError } from '../../lib/report-error';

import { cutOutDrawing } from '../../lib/image-processing/cutOutDrawing';
import {
  detectFishOrientation,
  type FishOrientation,
} from '../../lib/image-processing/detectFishOrientation';
import { PhotoProblem } from '../../lib/image-processing/photoProblem';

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
      setError('Please select an image.');
      return;
    }

    if (scanMode === 'template' && !selectedTemplate) {
      setError('Choose a coloring page first.');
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
        setError(err.message);
      } else {
        reportError(err);
        setError("We couldn't read this photo. Try another one.");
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

  // The app has the phone's own camera, with its focus and flash.
  const takePhoto = async () => {
    try {
      const photo = await takePhotoInApp();
      if (photo) await processPhoto(photo);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The camera didn't open. Choose a photo.");
    }
  };

  const handleAddToAquarium = async () => {
    if (!processedImage || savingRef.current || isProcessing) {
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
        throw new Error('Not enough space in this aquarium.');
      }

      await createFish(aquariumId, fish, aquariumFish.length);

      if (onSaved) {
        onSaved();
      } else {
        navigate(`/aquariums/${encodeURIComponent(aquariumId)}`);
      }
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to add fish to aquarium.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const busy = isProcessing || saving;

  return (
    <div className="scan">
      {!page && (
        <div className="scan__choice ui-segments" role="group" aria-label="What are you scanning?">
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
            My own drawing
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
            A coloring page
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
        aria-label="Choose a fish drawing photo"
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
            alt={imageUrl ? 'Your photo' : ''}
          />
          <div className="scan__start">
            {isProcessing ? (
              <p role="status">Cutting your fish out of the paper…</p>
            ) : (
              <>
                <p>
                  {scanMode === 'template'
                    ? 'Keep the whole page in the picture.'
                    : 'Keep the whole sheet in the picture. Good light works best.'}
                </p>
                {error && (
                  <p className="ui-error" role="alert">
                    {error}
                  </p>
                )}
                <Button
                  onClick={() => (inPhoneApp() ? void takePhoto() : setCameraOpen(true))}
                  disabled={(scanMode === 'template' && !selectedTemplate) || busy}
                >
                  <Icon name="camera" />
                  Use the camera
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => inputRef.current?.click()}
                  disabled={busy}
                >
                  <Icon name="upload" />
                  Choose a photo
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      {processedImage && (
        <div className="scan__result">
          <div className="scan__fish">
            <img src={previewImage ?? processedImage} alt="Your fish, cut out of the paper" />
          </div>

          <div className="scan__details">
            <div className="scan__facing">
              <span>It looks to the</span>
              {/* Only the answer changes, never the picture: the guess about it can be wrong. */}
              <div className="ui-segments" role="group" aria-label="Fish head direction">
                <button
                  type="button"
                  aria-pressed={orientation === 'left'}
                  disabled={busy}
                  onClick={() => setOrientation('left')}
                >
                  Left
                </button>
                <button
                  type="button"
                  aria-pressed={orientation === 'right'}
                  disabled={busy}
                  onClick={() => setOrientation('right')}
                >
                  Right
                </button>
              </div>
            </div>
            <label htmlFor="scan-fish-color">
              Color strength <span>{Math.round(colorBoost * 100)}%</span>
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
              Size <span>{Math.round(fishSize * 100)}%</span>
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
              Name <span>(optional)</span>
            </label>
            <input
              id="scan-fish-name"
              className="ui-input"
              value={name}
              maxLength={FISH_NAME_MAX_LENGTH}
              autoComplete="off"
              placeholder="Bubbles"
              onChange={(event) => setName(event.target.value)}
              disabled={saving}
            />
            <ArtistField value={artist} onChange={setArtist} disabled={saving} />

            {(error ?? saveError) && (
              <p className="ui-error" role="alert">
                {error ?? saveError}
              </p>
            )}

            <Button onClick={() => void handleAddToAquarium()} disabled={busy}>
              {onFish ? 'Watch it swim' : saving ? 'Adding…' : 'Add to aquarium'}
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
              Try another photo
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
