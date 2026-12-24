import {useRef, useState, type FormEvent} from 'react';
import {AlertCircle, CheckCircle2, FileText, LocateFixed, MapPin} from 'lucide-react';
import type {PileSize, ReportCategory} from '../../types/saaftrack';
import {
  KARACHI_DISTRICTS,
  PILE_SIZE_OPTIONS,
  REPORT_CATEGORIES,
  REPORT_CATEGORY_LABELS,
} from '../../utils/constants';
import {
  normalizePileSize,
  validateOptionalCoordinates,
  validatePublicWasteReport,
} from '../../utils/wasteReporting';
import {Button} from '../ui/Button';
import {Card} from '../ui/Card';
import {Input, Select, Textarea} from '../ui/FormControls';

interface ReportGarbageViewProps {
  onSubmitReport: (payload: {
    category: ReportCategory;
    description: string;
    district: string;
    area: string;
    locationDescription: string;
    latitude?: number;
    longitude?: number;
    estimatedSize?: PileSize;
  }) => Promise<string>;
  onViewMyReports: () => void;
}

export function ReportGarbageView({onSubmitReport, onViewMyReports}: ReportGarbageViewProps) {
  const [category, setCategory] = useState<ReportCategory>('mixed_waste');
  const [district, setDistrict] = useState<string>('South');
  const [area, setArea] = useState('');
  const [locationDescription, setLocationDescription] = useState('');
  const [description, setDescription] = useState('');
  const [estimatedSize, setEstimatedSize] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [createdReportId, setCreatedReportId] = useState<string | null>(null);
  const [createdCategory, setCreatedCategory] = useState<ReportCategory | null>(null);

  /* Ref guard prevents duplicate Firestore submissions from rapid repeated clicks */
  const submittingRef = useRef(false);

  const resetForm = () => {
    setCategory('mixed_waste');
    setDistrict('South');
    setArea('');
    setLocationDescription('');
    setDescription('');
    setEstimatedSize('');
    setLatitude('');
    setLongitude('');
    setGpsStatus(null);
    setErrors({});
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation is not supported in this browser. Enter location details manually.');
      return;
    }
    setGpsBusy(true);
    setGpsStatus('Requesting optional browser GPS coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(String(Number(pos.coords.latitude.toFixed(6))));
        setLongitude(String(Number(pos.coords.longitude.toFixed(6))));
        setGpsStatus('GPS coordinates attached.');
        setGpsBusy(false);
        setErrors((prev) => ({...prev, coordinates: ''}));
      },
      () => {
        setGpsStatus('Location permission denied or unavailable. You can still submit manually.');
        setGpsBusy(false);
      },
      {timeout: 10000}
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) {
      return;
    }

    const nextErrors = validatePublicWasteReport({
      category,
      description,
      district,
      area,
      locationDescription,
      latitude,
      longitude,
      estimatedSize,
    });

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const coordCheck = validateOptionalCoordinates(latitude, longitude);
    if (coordCheck.error) {
      setErrors({coordinates: coordCheck.error});
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setErrors({});

    try {
      const id = await onSubmitReport({
        category,
        description: description.trim(),
        district: district.trim(),
        area: area.trim(),
        locationDescription: locationDescription.trim(),
        ...(coordCheck.value.latitude !== undefined && coordCheck.value.longitude !== undefined
          ? {
              latitude: coordCheck.value.latitude,
              longitude: coordCheck.value.longitude,
            }
          : {}),
        ...(normalizePileSize(estimatedSize)
          ? {estimatedSize: normalizePileSize(estimatedSize)}
          : {}),
      });
      setCreatedCategory(category);
      setCreatedReportId(id);
      resetForm();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setErrors({
        submit:
          message.includes('permission') || message.includes('PERMISSION_DENIED')
            ? 'Permission denied. Make sure you are signed in with a verified, active Public User account.'
            : message.includes('FirestoreErrorInfo') || message.startsWith('{')
              ? 'Could not save your report to Cloud Firestore. Please verify your inputs and try again.'
              : message || 'Failed to submit waste report.',
      });
    } finally {
      setSubmitting(false);
      submittingRef.current = false;
    }
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h2 className="text-[22px] font-semibold tracking-tight text-[#17242B]">
          Report Garbage
        </h2>
        <p className="mt-1 text-[13.5px] text-[#68777D]">
          Submit a Karachi waste report directly to Cloud Firestore with status{' '}
          <code className="font-mono text-[#101D24]">submitted</code>. Text locations and optional
          GPS only — no image uploads or paid storage.
        </p>
      </div>

      {createdReportId && (
        <Card className="border-[#A6F56B] bg-[#EEFBE2]/70 space-y-3">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 text-[#285B0A] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-[15px] font-semibold text-[#17242B]">
                Waste report submitted successfully
              </h3>
              <p className="text-[13px] text-[#285B0A]">
                Your {createdCategory ? REPORT_CATEGORY_LABELS[createdCategory].toLowerCase() : 'waste'}{' '}
                report has been saved with initial status <strong>submitted</strong>.
              </p>
              <div className="text-[12.5px] text-[#17242B]">
                Report ID:{' '}
                <code className="font-mono font-semibold text-[#101D24] bg-[#FFFFFF] border border-[#A6F56B] rounded px-1.5 py-0.5">
                  {createdReportId}
                </code>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button variant="primary" size="sm" leftIcon={<FileText className="h-3.5 w-3.5 text-[#A6F56B]" />} onClick={onViewMyReports}>
              View My Reports
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setCreatedReportId(null)}>
              Submit Another Report
            </Button>
          </div>
        </Card>
      )}

      <Card>
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          {errors.submit && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-[#E8ABA9] bg-[#FDECEB] px-3.5 py-2.5 text-[13px] text-[#A9322E]"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errors.submit}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Waste Category *"
              value={category}
              disabled={submitting}
              onChange={(e) => {
                setCategory(e.target.value as ReportCategory);
                if (errors.category) setErrors((p) => ({...p, category: ''}));
              }}
              error={errors.category}
              options={REPORT_CATEGORIES.map((c) => ({value: c.value, label: c.label}))}
            />
            <Select
              label="District *"
              value={district}
              disabled={submitting}
              onChange={(e) => {
                setDistrict(e.target.value);
                if (errors.district) setErrors((p) => ({...p, district: ''}));
              }}
              error={errors.district}
              options={KARACHI_DISTRICTS.map((d) => ({value: d, label: `District ${d}`}))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Area / Neighbourhood *"
              placeholder="e.g., Gulshan-e-Iqbal Block 7"
              value={area}
              disabled={submitting}
              onChange={(e) => {
                setArea(e.target.value);
                if (errors.area) setErrors((p) => ({...p, area: ''}));
              }}
              error={errors.area}
            />
            <Select
              label="Estimated Pile Size (Optional)"
              value={estimatedSize}
              disabled={submitting}
              onChange={(e) => {
                setEstimatedSize(e.target.value);
                if (errors.estimatedSize) setErrors((p) => ({...p, estimatedSize: ''}));
              }}
              error={errors.estimatedSize}
              options={[
                {value: '', label: 'Not specified'},
                ...PILE_SIZE_OPTIONS.map((o) => ({value: o.value, label: o.label})),
              ]}
            />
          </div>

          <Input
            label="Detailed Location Description / Nearby Landmark *"
            placeholder="e.g., Corner service lane opposite utility store gate"
            value={locationDescription}
            disabled={submitting}
            onChange={(e) => {
              setLocationDescription(e.target.value);
              if (errors.locationDescription) {
                setErrors((p) => ({...p, locationDescription: ''}));
              }
            }}
            error={errors.locationDescription}
          />

          <Textarea
            label="Description *"
            rows={4}
            placeholder="Describe the waste issue, condition, blockage or smell, and access details for collection teams (minimum 10 characters)..."
            value={description}
            disabled={submitting}
            onChange={(e) => {
              setDescription(e.target.value);
              if (errors.description) setErrors((p) => ({...p, description: ''}));
            }}
            error={errors.description}
          />

          {/* Optional GPS Coordinates */}
          <div className="rounded-xl border border-[#DDE6E5] bg-[#FAFDFC] p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#17242B]">
                  <MapPin className="h-4 w-4 text-[#158B84]" />
                  <span>GPS Coordinates (Optional)</span>
                </div>
                <p className="text-[12px] text-[#68777D]">
                  Location permission is never required. Use browser GPS or enter coordinates
                  manually, or leave blank.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {(latitude || longitude) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={submitting || gpsBusy}
                    onClick={() => {
                      setLatitude('');
                      setLongitude('');
                      setGpsStatus(null);
                      setErrors((p) => ({...p, coordinates: ''}));
                    }}
                  >
                    Clear
                  </Button>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={submitting || gpsBusy}
                  leftIcon={<LocateFixed className="h-3.5 w-3.5" />}
                  onClick={handleUseGps}
                >
                  {gpsBusy ? 'Locating...' : 'Use Browser GPS'}
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Latitude"
                placeholder="e.g., 24.8607"
                inputMode="decimal"
                value={latitude}
                disabled={submitting}
                onChange={(e) => {
                  setLatitude(e.target.value);
                  if (errors.coordinates) setErrors((p) => ({...p, coordinates: ''}));
                }}
              />
              <Input
                label="Longitude"
                placeholder="e.g., 67.0011"
                inputMode="decimal"
                value={longitude}
                disabled={submitting}
                onChange={(e) => {
                  setLongitude(e.target.value);
                  if (errors.coordinates) setErrors((p) => ({...p, coordinates: ''}));
                }}
              />
            </div>

            {errors.coordinates && (
              <p role="alert" className="text-[12px] text-[#B93834]">
                {errors.coordinates}
              </p>
            )}
            {!errors.coordinates && gpsStatus && (
              <p className="text-[12px] text-[#0E6B66]">{gpsStatus}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EAF0F0]">
            <p className="text-[12px] text-[#68777D]">
              Submitted under your verified account UID automatically. No images or fake quantities
              are collected.
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                disabled={submitting}
                onClick={resetForm}
              >
                Reset
              </Button>
              <Button
                variant="lime"
                type="submit"
                disabled={submitting}
              >
                {submitting ? 'Submitting...' : 'Submit Report'}
              </Button>
            </div>
          </div>
        </form>
      </Card>
    </div>
  );
}
