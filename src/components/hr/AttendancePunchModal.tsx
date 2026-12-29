import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  MapPin,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import type { AttendanceAssignedProject } from '@/lib/types';
import { Button, Modal, TextArea } from '@/components/erp/ui';

export interface GpsReading {
  latitude: number;
  longitude: number;
  accuracy: number;
}

const GPS_WATCH_TIMEOUT_MS = 35_000;
const GPS_TARGET_ACCURACY_M = 10;
const GPS_STALE_TOLERANCE_MS = 5_000;

interface AttendancePunchModalProps {
  mode: 'check-in' | 'check-out';
  project: AttendanceAssignedProject;
  isSubmitting: boolean;
  serverError: string | null;
  onClose: () => void;
  onSubmit: (payload: { gps: GpsReading; selfieFile: File | null; notes: string }) => void;
}

function formatGeolocationError(err: GeolocationPositionError): string {
  switch (err.code) {
    case err.PERMISSION_DENIED:
      return 'Location permission denied. Please enable GPS/location access in your browser settings and retry.';
    case err.POSITION_UNAVAILABLE:
      return 'GPS location is unavailable. Please ensure location services are enabled on your device.';
    case err.TIMEOUT:
      return 'GPS location request timed out. Move to an open area and click Retry GPS.';
    default:
      return err.message || 'Unable to acquire GPS location.';
  }
}

function formatCameraError(err: unknown): string {
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      return 'Camera permission denied. Please allow camera access in your browser settings to capture a selfie.';
    }
    if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      return 'No camera device found. A working camera is required to capture your attendance selfie.';
    }
    if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
      return 'Camera is currently in use by another application. Close the other app and click Retry Camera.';
    }
  }
  return err instanceof Error ? err.message : 'Unable to start camera.';
}

export function AttendancePunchModal({
  mode,
  project,
  isSubmitting,
  serverError,
  onClose,
  onSubmit,
}: AttendancePunchModalProps) {
  const selfieRequired = project.check_in_method === 'SELFIE_AND_LOCATION';

  const [gps, setGps] = useState<GpsReading | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsRefining, setGpsRefining] = useState(false);
  const [gpsSamples, setGpsSamples] = useState(0);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [selfiePreviewUrl, setSelfiePreviewUrl] = useState<string | null>(null);
  const [notes, setNotes] = useState('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const watchTimerRef = useRef<number | null>(null);
  const bestGpsRef = useRef<GpsReading | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const stopGpsWatch = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation?.clearWatch) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }
    watchIdRef.current = null;
    if (watchTimerRef.current !== null) {
      window.clearTimeout(watchTimerRef.current);
      watchTimerRef.current = null;
    }
    setGpsRefining(false);
  }, []);

  const fetchGps = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('Geolocation is not supported by this browser.');
      return;
    }
    stopGpsWatch();
    bestGpsRef.current = null;
    setGps(null);
    setGpsSamples(0);
    setGpsLoading(true);
    setGpsRefining(true);
    setGpsError(null);

    const watchStartedAt = Date.now();

    const handlePosition = (pos: GeolocationPosition) => {
      if (
        typeof pos.timestamp === 'number' &&
        pos.timestamp < watchStartedAt - GPS_STALE_TOLERANCE_MS
      ) {
        return;
      }

      const { latitude, longitude, accuracy } = pos.coords;
      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        !Number.isFinite(accuracy) ||
        accuracy <= 0
      ) {
        return;
      }

      const candidate: GpsReading = {
        latitude,
        longitude,
        accuracy: Math.round(accuracy * 100) / 100,
      };

      setGpsSamples((n) => n + 1);
      setGpsLoading(false);

      if (!bestGpsRef.current || candidate.accuracy < bestGpsRef.current.accuracy) {
        bestGpsRef.current = candidate;
        setGps(candidate);
      }

      if (candidate.accuracy <= GPS_TARGET_ACCURACY_M) {
        stopGpsWatch();
      }
    };

    const handleError = (err: GeolocationPositionError) => {
      if (bestGpsRef.current && err.code === err.TIMEOUT) {
        stopGpsWatch();
        setGpsLoading(false);
        return;
      }
      stopGpsWatch();
      bestGpsRef.current = null;
      setGps(null);
      setGpsError(formatGeolocationError(err));
      setGpsLoading(false);
    };

    if (typeof navigator.geolocation.watchPosition === 'function') {
      watchIdRef.current = navigator.geolocation.watchPosition(
        handlePosition,
        handleError,
        { enableHighAccuracy: true, timeout: GPS_WATCH_TIMEOUT_MS, maximumAge: 0 },
      );

      watchTimerRef.current = window.setTimeout(() => {
        if (bestGpsRef.current) {
          stopGpsWatch();
          setGpsLoading(false);
        } else {
          stopGpsWatch();
          setGpsError('GPS location request timed out. Move to an open area and click Retry GPS.');
          setGpsLoading(false);
        }
      }, GPS_WATCH_TIMEOUT_MS);
    } else {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          handlePosition(pos);
          stopGpsWatch();
        },
        handleError,
        { enableHighAccuracy: true, timeout: GPS_WATCH_TIMEOUT_MS, maximumAge: 0 },
      );
    }
  }, [stopGpsWatch]);

  const startCamera = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is unavailable in this browser or requires HTTPS / localhost.');
      return;
    }
    stopCamera();
    setCameraLoading(true);
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
    } catch (err) {
      setCameraError(formatCameraError(err));
    } finally {
      setCameraLoading(false);
    }
  }, [stopCamera]);

  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      void Promise.resolve(videoRef.current.play?.()).catch(() => {});
    }
  }, [cameraActive]);

  useEffect(() => {
    fetchGps();
    if (selfieRequired) {
      void startCamera();
    }
    return () => {
      stopGpsWatch();
      stopCamera();
    };
  }, [fetchGps, selfieRequired, startCamera, stopCamera, stopGpsWatch]);

  useEffect(() => {
    return () => {
      if (selfiePreviewUrl) URL.revokeObjectURL(selfiePreviewUrl);
    };
  }, [selfiePreviewUrl]);

  const captureSelfie = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('Camera stream is not ready yet. Please wait a moment and try again.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setCameraError('Unable to capture image from camera.');
      return;
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setCameraError('Failed to encode selfie image.');
          return;
        }
        const file = new File([blob], `${mode}-selfie-${Date.now()}.jpg`, { type: 'image/jpeg' });
        if (selfiePreviewUrl) URL.revokeObjectURL(selfiePreviewUrl);
        setSelfieFile(file);
        setSelfiePreviewUrl(URL.createObjectURL(blob));
        stopCamera();
      },
      'image/jpeg',
      0.9,
    );
  };

  const retakeSelfie = () => {
    if (selfiePreviewUrl) URL.revokeObjectURL(selfiePreviewUrl);
    setSelfieFile(null);
    setSelfiePreviewUrl(null);
    void startCamera();
  };

  const canSubmit =
    !isSubmitting &&
    !gpsLoading &&
    gps !== null &&
    (!selfieRequired || selfieFile !== null);

  const handleConfirm = () => {
    if (!gps) return;
    if (selfieRequired && !selfieFile) return;
    stopGpsWatch();
    onSubmit({ gps, selfieFile, notes });
  };

  return (
    <Modal
      title={mode === 'check-in' ? 'Verify Check-In' : 'Verify Check-Out'}
      subtitle={`${project.code ? `${project.code} · ` : ''}${project.name}`}
      size="md"
      onClose={() => {
        stopGpsWatch();
        stopCamera();
        onClose();
      }}
      footer={
        <>
          <Button
            variant="outline"
            disabled={isSubmitting}
            onClick={() => {
              stopGpsWatch();
              stopCamera();
              onClose();
            }}
          >
            Cancel
          </Button>
          <Button
            variant={mode === 'check-out' ? 'success' : 'primary'}
            loading={isSubmitting}
            disabled={!canSubmit}
            onClick={handleConfirm}
          >
            {mode === 'check-in' ? 'Confirm Check In' : 'Confirm Check Out'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Verification mode banner */}
        <div className="rounded-xl border border-border/80 bg-muted/40 px-3.5 py-2.5 flex items-center justify-between text-xs">
          <span className="text-muted-foreground">Verification mode</span>
          <span className="font-semibold text-foreground">
            {selfieRequired ? 'Selfie + GPS Location (Required)' : 'GPS Location Only'}
          </span>
        </div>

        {/* GPS Location section */}
        <div className="rounded-xl border border-border p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <MapPin className="w-4 h-4 text-primary" />
              <span>GPS Location</span>
            </div>
            <Button size="sm" variant="outline" icon={RefreshCw} loading={gpsLoading} onClick={fetchGps}>
              {gps ? 'Refresh GPS' : 'Retry GPS'}
            </Button>
          </div>

          {gpsLoading && !gps && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground py-1">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Acquiring high-accuracy GPS coordinates…</span>
            </div>
          )}

          {gps && (
            <div className="space-y-2 text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-lg px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {gpsRefining ? (
                    <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  )}
                  <p className="font-medium">
                    {gpsRefining
                      ? `Refining GPS accuracy (${gpsSamples} reading${gpsSamples === 1 ? '' : 's'})…`
                      : 'Location captured'}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 border-t border-emerald-200/70 dark:border-emerald-800/50 text-[11px]">
                <div>
                  <span className="opacity-75 block">Latitude</span>
                  <span className="font-mono font-semibold">{gps.latitude}</span>
                </div>
                <div>
                  <span className="opacity-75 block">Longitude</span>
                  <span className="font-mono font-semibold">{gps.longitude}</span>
                </div>
                <div>
                  <span className="opacity-75 block">GPS Accuracy</span>
                  <span className="font-mono font-semibold">±{gps.accuracy} m</span>
                </div>
              </div>
            </div>
          )}

          {!gpsLoading && gpsError && (
            <div className="flex items-start gap-2 text-xs text-destructive bg-destructive/10 border border-destructive/30 rounded-lg px-3 py-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{gpsError}</span>
            </div>
          )}
        </div>

        {/* Camera Selfie section (only in SELFIE_AND_LOCATION mode) */}
        {selfieRequired && (
          <div className="rounded-xl border border-border p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Camera className="w-4 h-4 text-primary" />
                <span>Selfie Capture (Required)</span>
              </div>
              {selfieFile && (
                <Button size="sm" variant="outline" icon={RotateCcw} onClick={retakeSelfie}>
                  Retake
                </Button>
              )}
            </div>

            {cameraLoading && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground py-4 justify-center">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Starting camera…</span>
              </div>
            )}

            {cameraError && (
              <div className="space-y-2">
                <div className="flex items-start gap-2 text-xs text-destructive bg-destructive/10 border border-destructive/30 rounded-lg px-3 py-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{cameraError}</span>
                </div>
                <Button size="sm" variant="outline" icon={RefreshCw} onClick={() => void startCamera()}>
                  Retry Camera
                </Button>
              </div>
            )}

            {cameraActive && !selfiePreviewUrl && (
              <div className="space-y-2.5">
                <div className="relative overflow-hidden rounded-xl border border-border bg-black aspect-video flex items-center justify-center">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover scale-x-[-1]"
                  />
                </div>
                <div className="flex justify-end">
                  <Button icon={Camera} onClick={captureSelfie}>
                    Capture Selfie
                  </Button>
                </div>
              </div>
            )}

            {selfiePreviewUrl && (
              <div className="space-y-2">
                <div className="overflow-hidden rounded-xl border border-emerald-300 dark:border-emerald-800 bg-black aspect-video flex items-center justify-center">
                  <img
                    src={selfiePreviewUrl}
                    alt="Captured selfie preview"
                    className="w-full h-full object-cover scale-x-[-1]"
                  />
                </div>
                <p className="text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Selfie ready to upload ({Math.round((selfieFile?.size ?? 0) / 1024)} KB)
                </p>
              </div>
            )}
          </div>
        )}

        <TextArea
          label="Notes (optional)"
          rows={2}
          placeholder="Any remarks for today's shift…"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        {serverError && (
          <div className="flex items-start gap-2 text-xs text-destructive bg-destructive/10 border border-destructive/30 rounded-xl px-3.5 py-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{serverError}</span>
          </div>
        )}
      </div>
    </Modal>
  );
}
