import {useState, type FormEvent} from 'react';
import {CheckCircle2, LocateFixed, MapPin, User, Weight} from 'lucide-react';
import type {
  Facility,
  LifecycleStatus,
  PriorityLevel,
  UserProfile,
  UserRole,
  WasteCategory,
  WasteReport,
} from '../types/saaftrack';
import {KARACHI_DISTRICTS, WASTE_CATEGORIES} from '../utils/constants';
import {formatKg, formatTimestamp, validateReportPayload} from '../utils/metrics';
import {Button} from './ui/Button';
import {Input, Select, Textarea} from './ui/FormControls';
import {Modal} from './ui/Modal';
import {PriorityLabel, StatusBadge} from './ui/StatusBadge';

interface NewWasteReportModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    category: WasteCategory;
    description: string;
    district: string;
    area: string;
    addressDescription: string;
    estimatedWeightKg: number;
    priority: PriorityLevel;
    gpsLat?: number;
    gpsLng?: number;
  }) => Promise<void>;
}

export function NewWasteReportModal({open, onClose, onSubmit}: NewWasteReportModalProps) {
  const [category, setCategory] = useState<WasteCategory>('Mixed Municipal');
  const [district, setDistrict] = useState<string>('South');
  const [area, setArea] = useState('');
  const [addressDescription, setAddressDescription] = useState('');
  const [description, setDescription] = useState('');
  const [estimatedWeightKg, setEstimatedWeightKg] = useState('');
  const [priority, setPriority] = useState<PriorityLevel>('Medium');
  const [gpsLat, setGpsLat] = useState<number | undefined>(undefined);
  const [gpsLng, setGpsLng] = useState<number | undefined>(undefined);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const resetForm = () => {
    setCategory('Mixed Municipal');
    setDistrict('South');
    setArea('');
    setAddressDescription('');
    setDescription('');
    setEstimatedWeightKg('');
    setPriority('Medium');
    setGpsLat(undefined);
    setGpsLng(undefined);
    setGpsStatus(null);
    setErrors({});
  };

  const handleClose = () => {
    if (submitting) {
      return;
    }
    resetForm();
    onClose();
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation is not supported in this browser.');
      return;
    }
    setGpsStatus('Requesting coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLat(Number(pos.coords.latitude.toFixed(6)));
        setGpsLng(Number(pos.coords.longitude.toFixed(6)));
        setGpsStatus('Coordinates attached.');
      },
      () => {
        setGpsStatus('Location permission denied or unavailable.');
      },
      {timeout: 10000}
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsedWeight = Number(estimatedWeightKg);
    const nextErrors = validateReportPayload({
      category,
      description,
      district,
      area,
      addressDescription,
      estimatedWeightKg: parsedWeight,
      gpsLat,
      gpsLng,
    });
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        category,
        description: description.trim(),
        district,
        area: area.trim(),
        addressDescription: addressDescription.trim(),
        estimatedWeightKg: parsedWeight,
        priority,
        gpsLat,
        gpsLng,
      });
      resetForm();
      onClose();
    } catch (err) {
      setErrors({
        submit: err instanceof Error ? err.message : 'Failed to save report to Firestore.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Submit Waste Report"
      subtitle="Text location and optional browser GPS only — no image uploads or paid storage"
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={handleClose} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="new-waste-report-form" disabled={submitting}>
            {submitting ? 'Saving...' : 'Submit Report'}
          </Button>
        </>
      }
    >
      <form id="new-waste-report-form" onSubmit={handleSubmit} className="space-y-4">
        {errors.submit && (
          <div className="rounded-lg border border-[#E8ABA9] bg-[#FDECEB] px-3 py-2 text-[12.5px] text-[#A9322E]">
            {errors.submit}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Select
            label="Waste Category"
            value={category}
            onChange={(e) => setCategory(e.target.value as WasteCategory)}
            options={WASTE_CATEGORIES.map((c) => ({value: c, label: c}))}
          />
          <Select
            label="District"
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            options={KARACHI_DISTRICTS.map((d) => ({value: d, label: `District ${d}`}))}
          />
          <Select
            label="Priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value as PriorityLevel)}
            options={[
              {value: 'High', label: 'High'},
              {value: 'Medium', label: 'Medium'},
              {value: 'Low', label: 'Low'},
            ]}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Area / Neighbourhood"
            placeholder="e.g., Gulshan-e-Iqbal Block 7"
            value={area}
            onChange={(e) => {
              setArea(e.target.value);
              if (errors.area) setErrors((p) => ({...p, area: ''}));
            }}
            error={errors.area}
          />
          <Input
            label="Estimated Weight (kg)"
            type="number"
            min={1}
            placeholder="e.g., 120"
            value={estimatedWeightKg}
            onChange={(e) => {
              setEstimatedWeightKg(e.target.value);
              if (errors.estimatedWeightKg) setErrors((p) => ({...p, estimatedWeightKg: ''}));
            }}
            error={errors.estimatedWeightKg}
            hint="Stored separately from confirmed collected weights"
          />
        </div>

        <Input
          label="Address / Location Description"
          placeholder="e.g., Service lane beside corner bin near market entrance"
          value={addressDescription}
          onChange={(e) => {
            setAddressDescription(e.target.value);
            if (errors.addressDescription) setErrors((p) => ({...p, addressDescription: ''}));
          }}
          error={errors.addressDescription}
        />

        <Textarea
          label="Description"
          rows={3}
          placeholder="Describe the waste issue, volume condition, and access details (min 10 chars)..."
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
            if (errors.description) setErrors((p) => ({...p, description: ''}));
          }}
          error={errors.description}
        />

        <div className="rounded-lg border border-[#DDE6E5] bg-[#F8FAFA] p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-[12.5px] text-[#68777D]">
            <div className="font-medium text-[#17242B]">Optional Browser GPS Coordinates</div>
            {gpsLat !== undefined && gpsLng !== undefined ? (
              <div className="font-mono text-[12px] text-[#106B65] tabular-nums">
                {gpsLat}, {gpsLng}
              </div>
            ) : (
              <div>{gpsStatus ?? 'Attach current device location (no Google Maps API used).'}</div>
            )}
          </div>
          <div className="flex items-center gap-2">
            {gpsLat !== undefined && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setGpsLat(undefined);
                  setGpsLng(undefined);
                  setGpsStatus(null);
                }}
              >
                Clear
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<LocateFixed className="h-3.5 w-3.5" />}
              onClick={handleUseGps}
            >
              Use Browser GPS
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

interface ReportDetailModalProps {
  report: WasteReport | null;
  userRole: UserRole;
  currentUid: string;
  collectors: UserProfile[];
  facilities: Facility[];
  onClose: () => void;
  onReview: (reportId: string, status: LifecycleStatus, reviewNote?: string, isOwnerCancel?: boolean) => Promise<void>;
  onAssignTask: (params: {
    report: WasteReport;
    collectorUid: string;
    collectorName: string;
    vehicleLabel: string;
    targetFacilityId?: string;
  }) => Promise<void>;
}

const LIFECYCLE_STEPS: LifecycleStatus[] = [
  'Pending',
  'Verified',
  'Assigned',
  'In Progress',
  'Collected',
  'Received',
  'Processed',
];

export function ReportDetailModal({
  report,
  userRole,
  currentUid,
  collectors,
  facilities,
  onClose,
  onReview,
  onAssignTask,
}: ReportDetailModalProps) {
  const [reviewNote, setReviewNote] = useState('');
  const [collectorUid, setCollectorUid] = useState('');
  const [vehicleLabel, setVehicleLabel] = useState('');
  const [targetFacilityId, setTargetFacilityId] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (!report) {
    return null;
  }

  const isOwner = report.reporterId === currentUid;
  const isAdmin = userRole === 'admin';
  const currentStepIdx = LIFECYCLE_STEPS.indexOf(report.status);
  const canOwnerCancel = !isAdmin && isOwner && report.status === 'Pending';

  const handleAction = async (fn: () => Promise<void>) => {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      onClose();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Operation denied or failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(report)}
      onClose={onClose}
      title={`${report.id} · ${report.category}`}
      subtitle={`Created ${formatTimestamp(report.createdAt)}`}
      size="lg"
      footer={
        <>
          {canOwnerCancel && (
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => handleAction(() => onReview(report.id, 'Cancelled', undefined, true))}
            >
              Cancel Report
            </Button>
          )}
          {isAdmin && report.status === 'Pending' && (
            <>
              <Button
                variant="danger"
                disabled={busy}
                onClick={() => handleAction(() => onReview(report.id, 'Rejected', reviewNote))}
              >
                Reject
              </Button>
              <Button
                variant="lime"
                disabled={busy}
                onClick={() => handleAction(() => onReview(report.id, 'Verified', reviewNote))}
              >
                Verify Report
              </Button>
            </>
          )}
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Close
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {actionError && (
          <div className="rounded-lg border border-[#E8ABA9] bg-[#FDECEB] px-3 py-2 text-[12.5px] text-[#A9322E]">
            {actionError}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PriorityLabel priority={report.priority} />
            <span className="text-[#DDE6E5]" aria-hidden="true">|</span>
            <StatusBadge status={report.status} />
          </div>
          {report.assignedTaskId && (
            <span className="font-mono text-[12px] text-[#68777D]">
              Task: {report.assignedTaskId}
            </span>
          )}
        </div>

        <p className="text-[13.5px] text-[#17242B] leading-relaxed">{report.description}</p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-lg bg-[#F4F7F6] border border-[#DDE6E5] text-[13px]">
          <div className="flex items-start gap-2.5">
            <MapPin className="h-4 w-4 text-[#158B84] shrink-0 mt-0.5" />
            <div>
              <div className="text-[11.5px] text-[#68777D]">Location</div>
              <div className="font-medium text-[#17242B]">{report.area}</div>
              <div className="text-[12px] text-[#68777D]">District {report.district}</div>
              <div className="text-[11.5px] text-[#68777D] mt-0.5">{report.addressDescription}</div>
              {report.gpsLat !== undefined && report.gpsLng !== undefined && (
                <div className="font-mono text-[11px] text-[#106B65] mt-1 tabular-nums">
                  GPS: {report.gpsLat}, {report.gpsLng}
                </div>
              )}
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <User className="h-4 w-4 text-[#158B84] shrink-0 mt-0.5" />
            <div>
              <div className="text-[11.5px] text-[#68777D]">Reporter</div>
              <div className="font-medium text-[#17242B]">{report.reporterName}</div>
              <div className="font-mono text-[11px] text-[#68777D] break-all">
                {report.reporterId.slice(0, 12)}...
              </div>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <Weight className="h-4 w-4 text-[#158B84] shrink-0 mt-0.5" />
            <div>
              <div className="text-[11.5px] text-[#68777D]">Estimated Weight</div>
              <div className="font-mono font-semibold text-[#17242B] tabular-nums">
                {formatKg(report.estimatedWeightKg)}
              </div>
              <div className="text-[11.5px] text-[#68777D]">Unverified estimate</div>
            </div>
          </div>
        </div>

        {/* Admin Review Note */}
        {isAdmin && report.status === 'Pending' && (
          <Textarea
            label="Admin Review Note (Optional)"
            rows={2}
            placeholder="Record verification note or rejection reason..."
            value={reviewNote}
            onChange={(e) => setReviewNote(e.target.value)}
          />
        )}

        {/* Admin Assign Task Section */}
        {isAdmin && report.status === 'Verified' && (
          <div className="rounded-lg border border-[#DDE6E5] bg-[#FAFDFC] p-4 space-y-3">
            <div className="text-[13.5px] font-semibold text-[#17242B]">Assign Collection Task</div>
            {collectors.length === 0 ? (
              <p className="text-[12.5px] text-[#68777D]">
                No users currently have the <code className="text-[#101D24]">collector</code> role. Promote a registered user in Users &amp; Teams before assigning a task.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Select
                    label="Collector"
                    value={collectorUid || collectors[0].uid}
                    onChange={(e) => setCollectorUid(e.target.value)}
                    options={collectors.map((c) => ({
                      value: c.uid,
                      label: `${c.displayName} (${c.email})`,
                    }))}
                  />
                  <Input
                    label="Vehicle Label"
                    placeholder="e.g., Compactor KHI-101"
                    value={vehicleLabel}
                    onChange={(e) => setVehicleLabel(e.target.value)}
                  />
                </div>
                {facilities.length > 0 && (
                  <Select
                    label="Target Facility (Optional)"
                    value={targetFacilityId}
                    onChange={(e) => setTargetFacilityId(e.target.value)}
                    options={[
                      {value: '', label: 'Select later'},
                      ...facilities.map((f) => ({value: f.id, label: `${f.name} (${f.district})`})),
                    ]}
                  />
                )}
                <div className="flex justify-end">
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={busy || !vehicleLabel.trim()}
                    onClick={() => {
                      const chosen = collectors.find((c) => c.uid === (collectorUid || collectors[0].uid));
                      if (!chosen) return;
                      void handleAction(() =>
                        onAssignTask({
                          report,
                          collectorUid: chosen.uid,
                          collectorName: chosen.displayName,
                          vehicleLabel: vehicleLabel.trim(),
                          targetFacilityId: targetFacilityId || undefined,
                        })
                      );
                    }}
                  >
                    Create Collection Task
                  </Button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Lifecycle Stepper */}
        <div>
          <div className="text-[12px] font-medium text-[#68777D] mb-2">Lifecycle Stage</div>
          {currentStepIdx >= 0 ? (
            <ol className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
              {LIFECYCLE_STEPS.map((step, idx) => {
                const completed = idx < currentStepIdx;
                const current = idx === currentStepIdx;
                return (
                  <li
                    key={step}
                    className={`rounded-lg border px-2 py-2 text-center text-[11px] font-medium ${
                      current
                        ? 'border-[#101D24] bg-[#101D24] text-[#A6F56B]'
                        : completed
                          ? 'border-[#A6F56B] bg-[#EEFBE2] text-[#285B0A]'
                          : 'border-[#DDE6E5] bg-[#FFFFFF] text-[#86969B]'
                    }`}
                  >
                    <span className="inline-flex items-center justify-center gap-1">
                      {completed && <CheckCircle2 className="h-3 w-3 shrink-0" />}
                      <span className="truncate">{step}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
          ) : (
            <div className="rounded-lg border border-[#E8ABA9] bg-[#FDECEB] px-3.5 py-2.5 text-[12.5px] text-[#A9322E]">
              Report status is <strong>{report.status}</strong>.
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
