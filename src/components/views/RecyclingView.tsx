import {useMemo, useState, type FormEvent} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Lock,
  Recycle,
  Scale,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {
  Facility,
  FacilityReceipt,
  ProcessingRecord,
  UserRole,
} from '../../types/saaftrack';
import {REPORT_CATEGORY_LABELS} from '../../utils/constants';
import {getAuthorizedFacilityIds} from '../../utils/facilityReceiving';
import {formatTimestamp} from '../../utils/metrics';
import {
  computeAdminProcessingSummary,
  filterUnprocessedReceiptsForOperator,
  PROCESSING_WEIGHT_TOLERANCE_KG,
  validateWasteProcessingInput,
  type WasteProcessingFormInput,
} from '../../utils/wasteProcessing';
import type {Step5CollectionTask} from '../../utils/wasteWorkflow';
import {Button} from '../ui/Button';
import {Card, CardHeader, MetricCard} from '../ui/Card';
import {DataTable, type DataTableColumn} from '../ui/DataTable';
import {EmptyState, LoadingSkeleton} from '../ui/FeedbackStates';
import {Input, SearchInput, Textarea} from '../ui/FormControls';
import {Modal} from '../ui/Modal';
import {StatusBadge} from '../ui/StatusBadge';

interface RecyclingViewProps {
  userRole: UserRole;
  currentUserUid: string;
  currentEmailVerified: boolean;
  currentIsActive: boolean;
  assignedFacilityId?: string;
  records: ProcessingRecord[];
  facilities: Facility[];
  tasks: Step5CollectionTask[];
  receipts: FacilityReceipt[];
  loading: boolean;
  onCompleteProcessing: (params: {
    receiptId: string;
    input: WasteProcessingFormInput;
  }) => Promise<void>;
}

function formatExactKg(value?: number): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '0 kg';
  return `${Number(value.toFixed(3)).toLocaleString('en-US')} kg`;
}

function formatCategoryLabel(category: string): string {
  return REPORT_CATEGORY_LABELS[category as keyof typeof REPORT_CATEGORY_LABELS] ?? category;
}

export function RecyclingView({
  userRole,
  currentUserUid,
  currentEmailVerified,
  currentIsActive,
  assignedFacilityId,
  records,
  facilities,
  tasks,
  receipts,
  loading,
  onCompleteProcessing,
}: RecyclingViewProps) {
  const [selectedReceipt, setSelectedReceipt] = useState<FacilityReceipt | null>(null);
  const [recycledWeightKg, setRecycledWeightKg] = useState('');
  const [compostedWeightKg, setCompostedWeightKg] = useState('');
  const [disposedWeightKg, setDisposedWeightKg] = useState('');
  const [processingNotes, setProcessingNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [search, setSearch] = useState('');
  const [inspectedRecord, setInspectedRecord] = useState<ProcessingRecord | null>(null);

  const actorContext = useMemo(
    () => ({
      uid: currentUserUid,
      role: userRole,
      emailVerified: currentEmailVerified,
      isActive: currentIsActive,
      assignedFacilityId,
    }),
    [currentUserUid, userRole, currentEmailVerified, currentIsActive, assignedFacilityId]
  );

  const authorizedFacilityIds = useMemo(
    () => getAuthorizedFacilityIds(actorContext, facilities),
    [actorContext, facilities]
  );

  const facilityMap = useMemo(() => {
    const map = new Map<string, Facility>();
    for (const f of facilities) {
      map.set(f.id, f);
    }
    return map;
  }, [facilities]);

  const taskMap = useMemo(() => {
    const map = new Map<string, Step5CollectionTask>();
    for (const t of tasks) {
      map.set(t.id, t);
    }
    return map;
  }, [tasks]);

  const unprocessedQueue = useMemo(
    () =>
      userRole === 'facility_operator'
        ? filterUnprocessedReceiptsForOperator(
            actorContext,
            receipts,
            tasks,
            facilities,
            records
          )
        : [],
    [userRole, actorContext, receipts, tasks, facilities, records]
  );

  const scopedRecords = useMemo(() => {
    if (userRole === 'admin') return records;
    return records.filter(
      (r) =>
        r.operatorUid === currentUserUid ||
        r.operatorId === currentUserUid ||
        authorizedFacilityIds.has(r.facilityId)
    );
  }, [userRole, records, currentUserUid, authorizedFacilityIds]);

  const filteredAdminRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return scopedRecords;
    return scopedRecords.filter(
      (r) =>
        r.id.toLowerCase().includes(q) ||
        (r.receiptId ?? '').toLowerCase().includes(q) ||
        (r.taskId ?? '').toLowerCase().includes(q) ||
        (r.reportId ?? '').toLowerCase().includes(q) ||
        r.facilityName.toLowerCase().includes(q) ||
        r.facilityId.toLowerCase().includes(q) ||
        formatCategoryLabel(r.category).toLowerCase().includes(q)
    );
  }, [scopedRecords, search]);

  const summary = useMemo(
    () => computeAdminProcessingSummary(scopedRecords),
    [scopedRecords]
  );

  const openProcessModal = (receipt: FacilityReceipt) => {
    setSelectedReceipt(receipt);
    /* Strictly initialize empty — never auto-copy receivedWeightKg into any output category */
    setRecycledWeightKg('');
    setCompostedWeightKg('');
    setDisposedWeightKg('');
    setProcessingNotes('');
    setError(null);
  };

  const liveBalance = useMemo(() => {
    if (!selectedReceipt || typeof selectedReceipt.receivedWeightKg !== 'number') {
      return null;
    }
    const rTrim = recycledWeightKg.trim();
    const cTrim = compostedWeightKg.trim();
    const dTrim = disposedWeightKg.trim();
    if (!rTrim && !cTrim && !dTrim) return null;

    const r = rTrim === '' ? NaN : Number(rTrim);
    const c = cTrim === '' ? NaN : Number(cTrim);
    const d = dTrim === '' ? NaN : Number(dTrim);
    if (!Number.isFinite(r) || !Number.isFinite(c) || !Number.isFinite(d)) {
      return {
        allEntered: false,
        receivedKg: selectedReceipt.receivedWeightKg,
      };
    }
    const sum = Number((r + c + d).toFixed(4));
    const diff = Number((sum - selectedReceipt.receivedWeightKg).toFixed(4));
    const matched = Math.abs(diff) <= PROCESSING_WEIGHT_TOLERANCE_KG;
    return {
      allEntered: true,
      receivedKg: selectedReceipt.receivedWeightKg,
      enteredSumKg: sum,
      diffKg: diff,
      matched,
    };
  }, [selectedReceipt, recycledWeightKg, compostedWeightKg, disposedWeightKg]);

  const handleProcessSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedReceipt) return;
    const linkedTask = taskMap.get(selectedReceipt.taskId);
    const facility = facilityMap.get(selectedReceipt.facilityId);
    const input: WasteProcessingFormInput = {
      recycledWeightKg,
      compostedWeightKg,
      disposedWeightKg,
      processingNotes,
    };

    const check = validateWasteProcessingInput({
      actor: actorContext,
      receipt: selectedReceipt,
      task: linkedTask,
      facility,
      existingRecords: records,
      input,
    });
    if (!check.valid) {
      setError(check.error || 'Enter valid non-negative weights matching the received weight.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await onCompleteProcessing({
        receiptId: selectedReceipt.id,
        input,
      });
      setSelectedReceipt(null);
      setRecycledWeightKg('');
      setCompostedWeightKg('');
      setDisposedWeightKg('');
      setProcessingNotes('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete waste processing.');
    } finally {
      setBusy(false);
    }
  };

  const queueColumns: DataTableColumn<FacilityReceipt>[] = [
    {
      key: 'id',
      header: 'Receipt / Task ID',
      render: (row) => (
        <div className="whitespace-nowrap">
          <div className="font-mono text-[12px] font-medium text-[#101D24]">{row.id}</div>
          <div className="font-mono text-[11px] text-[#68777D]">{row.taskId}</div>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Facility & Category',
      render: (row) => (
        <div>
          <div className="font-medium text-[#17242B]">{formatCategoryLabel(row.category)}</div>
          <div className="text-[12px] text-[#68777D]">{row.facilityName}</div>
        </div>
      ),
    },
    {
      key: 'receivedWeightKg',
      header: 'Received Weight',
      align: 'right',
      render: (row) => (
        <span className="font-mono text-[12.5px] font-semibold text-[#0E6B66] tabular-nums whitespace-nowrap">
          {formatExactKg(row.receivedWeightKg)}
        </span>
      ),
    },
    {
      key: 'receivedAt',
      header: 'Receiving Timestamp',
      render: (row) => (
        <span className="font-mono text-[11.5px] text-[#68777D] whitespace-nowrap">
          {formatTimestamp(row.receivedAt ?? row.createdAt)}
        </span>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      align: 'right',
      render: (row) => (
        <Button
          variant="lime"
          size="sm"
          leftIcon={<Recycle className="h-3.5 w-3.5" />}
          onClick={(e) => {
            e.stopPropagation();
            openProcessModal(row);
          }}
        >
          Process Waste
        </Button>
      ),
    },
  ];

  const recordColumns: DataTableColumn<ProcessingRecord>[] = [
    {
      key: 'id',
      header: 'Record / References',
      render: (row) => (
        <div className="whitespace-nowrap">
          <div className="font-mono text-[12px] font-medium text-[#101D24]">{row.id}</div>
          <div className="font-mono text-[11px] text-[#68777D]">
            {row.receiptId ?? '—'}
            {row.taskId ? ` · ${row.taskId}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'facility',
      header: 'Facility & Category',
      render: (row) => (
        <div>
          <div className="font-medium text-[#17242B]">{row.facilityName}</div>
          <div className="text-[12px] text-[#68777D]">
            {row.facilityId} · {formatCategoryLabel(row.category)}
          </div>
        </div>
      ),
    },
    {
      key: 'recycled',
      header: 'Recycled',
      align: 'right',
      render: (row) => (
        <span className="font-mono text-[12.5px] font-medium text-[#285B0A] tabular-nums whitespace-nowrap">
          {formatExactKg(row.recycledWeightKg)}
        </span>
      ),
    },
    {
      key: 'composted',
      header: 'Composted',
      align: 'right',
      render: (row) => (
        <span className="font-mono text-[12.5px] font-medium text-[#0E6B66] tabular-nums whitespace-nowrap">
          {formatExactKg(row.compostedWeightKg)}
        </span>
      ),
    },
    {
      key: 'disposed',
      header: 'Disposed',
      align: 'right',
      render: (row) => (
        <span className="font-mono text-[12.5px] text-[#45565D] tabular-nums whitespace-nowrap">
          {formatExactKg(row.disposedWeightKg)}
        </span>
      ),
    },
    {
      key: 'completedAt',
      header: 'Completed At',
      render: (row) => (
        <span className="font-mono text-[11.5px] text-[#68777D] whitespace-nowrap">
          {formatTimestamp(row.completedAt ?? row.createdAt)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <div className="flex items-center gap-1.5 whitespace-nowrap">
          <StatusBadge status={row.status} />
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Eye className="h-3.5 w-3.5" />}
            onClick={(e) => {
              e.stopPropagation();
              setInspectedRecord(row);
            }}
          >
            Details
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[22px] font-semibold tracking-tight text-[#17242B]">
            {userRole === 'facility_operator'
              ? 'Waste Processing & Final Disposal'
              : 'Processing & Disposal Monitoring'}
          </h2>
          <p className="mt-1 text-[13.5px] text-[#68777D]">
            {userRole === 'facility_operator'
              ? 'Allocate facility-received loads strictly into recycled, composted, and final disposed kilograms'
              : 'Live recycled, composted, and final disposal totals compiled strictly from immutable Firestore processing records'}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-md border border-[#39D5CB]/60 bg-[#E8FAF8] px-2.5 py-1 text-[12px] font-medium text-[#0E6B66]">
          <ShieldCheck className="h-3.5 w-3.5" />
          {userRole === 'facility_operator' ? 'Immutable Processing Stage' : 'Live Processing Audit'}
        </span>
      </div>

      {/* Live Firestore Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {userRole === 'facility_operator' ? (
          <MetricCard
            label="Pending Processing"
            value={String(unprocessedQueue.length)}
            helperText="unprocessed received receipts"
            accent="golden"
            icon={<Scale className="h-4 w-4" />}
          />
        ) : (
          <MetricCard
            label="Completed Batches"
            value={String(summary.totalProcessedRecords)}
            helperText="immutable Firestore records"
            accent="deep"
            icon={<CheckCircle2 className="h-4 w-4" />}
          />
        )}
        <MetricCard
          label="Total Recycled"
          value={formatExactKg(summary.totalRecycledKg)}
          helperText="confirmed recycled output"
          accent="lime"
          icon={<Recycle className="h-4 w-4" />}
        />
        <MetricCard
          label="Total Composted"
          value={formatExactKg(summary.totalCompostedKg)}
          helperText="confirmed organic recovery"
          accent="teal"
          icon={<Recycle className="h-4 w-4" />}
        />
        <MetricCard
          label="Total Disposed"
          value={formatExactKg(summary.totalDisposedKg)}
          helperText="confirmed final disposal"
          accent="deep"
          icon={<Trash2 className="h-4 w-4" />}
        />
      </div>

      {/* Step 8 Part 1: Facility Operator Processing Queue */}
      {userRole === 'facility_operator' && (
        <Card padding="none">
          <div className="px-5 pt-5 pb-3">
            <CardHeader
              title="Ready for Waste Processing"
              subtitle="Only unprocessed receipts belonging to your authorized facility with status Facility Received are listed"
              className="mb-0"
            />
          </div>
          {loading ? (
            <LoadingSkeleton rows={3} />
          ) : (
            <DataTable
              caption="Unprocessed facility-received waste receipts"
              columns={queueColumns}
              rows={unprocessedQueue}
              onRowClick={openProcessModal}
              emptyState={
                <EmptyState
                  icon={<Recycle className="h-5 w-5" />}
                  title="No unprocessed receipts ready"
                  description="Deliveries weighed in Facility Receiving appear here while their task status is Facility Received."
                />
              }
            />
          )}
        </Card>
      )}

      {/* Admin Search Bar */}
      {userRole === 'admin' && (
        <Card padding="sm">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex-1 min-w-[240px]">
              <label
                htmlFor="processing-records-search"
                className="block text-[12px] font-medium text-[#68777D] mb-1"
              >
                Search processing records
              </label>
              <SearchInput
                id="processing-records-search"
                value={search}
                onChange={setSearch}
                placeholder="Search record ID, receipt ID, task ID, facility, or category..."
              />
            </div>
            {search.trim() !== '' && (
              <Button variant="secondary" size="sm" onClick={() => setSearch('')}>
                Clear search
              </Button>
            )}
          </div>
        </Card>
      )}

      {/* Completed Processing Records Table */}
      <Card padding="none">
        <div className="px-5 pt-5 pb-3 flex flex-wrap items-center justify-between gap-2">
          <CardHeader
            title="Completed Processing Records"
            subtitle="Read-only immutable processing logs reconciled against facility received weights"
            className="mb-0"
          />
          <span className="inline-flex items-center gap-1 rounded border border-[#DDE6E5] bg-[#FAFDFC] px-2 py-0.5 text-[11.5px] text-[#68777D]">
            <Lock className="h-3 w-3" />
            Immutable after completion
          </span>
        </div>
        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : (
          <DataTable
            caption="Firestore processing records"
            columns={recordColumns}
            rows={userRole === 'admin' ? filteredAdminRecords : scopedRecords}
            onRowClick={setInspectedRecord}
            emptyState={
              <EmptyState
                icon={<Recycle className="h-5 w-5" />}
                title="No processing records logged yet"
                description={
                  userRole === 'facility_operator'
                    ? 'Process a facility-received receipt above to record recycled, composted, and disposed weights.'
                    : 'Completed processing records appear here once facility operators process received waste.'
                }
              />
            }
          />
        )}
      </Card>

      {/* Step 8 Operator Waste Processing Modal */}
      <Modal
        open={Boolean(selectedReceipt)}
        onClose={() => !busy && setSelectedReceipt(null)}
        title="Process Received Waste"
        subtitle={
          selectedReceipt
            ? `Receipt ${selectedReceipt.id} · Task ${selectedReceipt.taskId}`
            : undefined
        }
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setSelectedReceipt(null)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="lime" type="submit" form="complete-processing-form" disabled={busy}>
              {busy ? 'Completing Processing...' : 'Complete Processing'}
            </Button>
          </>
        }
      >
        {selectedReceipt && (
          <form
            id="complete-processing-form"
            onSubmit={handleProcessSubmit}
            noValidate
            className="space-y-4"
          >
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[#E8ABA9] bg-[#FDECEB] px-3 py-2 text-[12.5px] text-[#A9322E]"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-[#DDE6E5] bg-[#FAFDFC] p-3.5 text-[12.5px]">
              <div>
                <dt className="text-[#68777D]">Facility</dt>
                <dd className="mt-0.5 font-medium text-[#17242B]">
                  {selectedReceipt.facilityName} ({selectedReceipt.facilityId})
                </dd>
              </div>
              <div>
                <dt className="text-[#68777D]">Waste Category</dt>
                <dd className="mt-0.5 font-medium text-[#17242B]">
                  {formatCategoryLabel(selectedReceipt.category)}
                </dd>
              </div>
              <div>
                <dt className="text-[#68777D]">Receiving Timestamp</dt>
                <dd className="mt-0.5 font-mono text-[#17242B]">
                  {formatTimestamp(selectedReceipt.receivedAt ?? selectedReceipt.createdAt)}
                </dd>
              </div>
              <div>
                <dt className="text-[#68777D]">Facility Received Weight (Target Total)</dt>
                <dd className="mt-0.5 font-mono text-[14px] font-semibold text-[#0E6B66]">
                  {formatExactKg(selectedReceipt.receivedWeightKg)}
                </dd>
              </div>
            </dl>

            <p className="text-[12px] text-[#68777D]">
              Enter the exact measured weight in kilograms for all three streams (enter{' '}
              <code className="font-mono">0</code> if a stream has zero weight). Combined total must
              equal <strong>{formatExactKg(selectedReceipt.receivedWeightKg)}</strong> within ±
              {PROCESSING_WEIGHT_TOLERANCE_KG} kg.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                label="Recycled Weight (kg) *"
                type="number"
                min="0"
                max="500000"
                step="0.001"
                placeholder="e.g., 25.2"
                value={recycledWeightKg}
                onChange={(e) => {
                  setRecycledWeightKg(e.target.value);
                  if (error) setError(null);
                }}
                disabled={busy}
                required
              />
              <Input
                label="Composted Weight (kg) *"
                type="number"
                min="0"
                max="500000"
                step="0.001"
                placeholder="e.g., 11.0"
                value={compostedWeightKg}
                onChange={(e) => {
                  setCompostedWeightKg(e.target.value);
                  if (error) setError(null);
                }}
                disabled={busy}
                required
              />
              <Input
                label="Disposed Weight (kg) *"
                type="number"
                min="0"
                max="500000"
                step="0.001"
                placeholder="e.g., 10.0"
                value={disposedWeightKg}
                onChange={(e) => {
                  setDisposedWeightKg(e.target.value);
                  if (error) setError(null);
                }}
                disabled={busy}
                required
              />
            </div>

            {liveBalance && (
              <div
                className={`rounded-lg border px-3.5 py-2.5 text-[12.5px] flex flex-wrap items-center justify-between gap-2 ${
                  !liveBalance.allEntered
                    ? 'border-[#DDE6E5] bg-[#FFFFFF] text-[#68777D]'
                    : liveBalance.matched
                      ? 'border-[#A6F56B] bg-[#EEFBE2] text-[#285B0A]'
                      : 'border-[#F0B85B]/70 bg-[#FDF4E3] text-[#8A5809]'
                }`}
              >
                <span>
                  {!liveBalance.allEntered
                    ? `Target Received Weight: ${liveBalance.receivedKg} kg`
                    : `Entered Sum: ${liveBalance.enteredSumKg} kg vs Received: ${liveBalance.receivedKg} kg`}
                </span>
                <span className="font-mono font-medium">
                  {!liveBalance.allEntered
                    ? 'Complete all 3 weight fields'
                    : liveBalance.matched
                      ? 'Reconciled (within ±0.001 kg)'
                      : `Difference: ${(liveBalance.diffKg ?? 0) > 0 ? '+' : ''}${liveBalance.diffKg} kg`}
                </span>
              </div>
            )}

            <Textarea
              label="Processing Notes (Optional)"
              rows={2}
              maxLength={500}
              placeholder="Sorting separation notes, baling lot, compost moisture, or landfill cell reference..."
              value={processingNotes}
              onChange={(e) => setProcessingNotes(e.target.value)}
              disabled={busy}
            />
          </form>
        )}
      </Modal>

      {/* Read-Only Record Inspection Modal */}
      <Modal
        open={Boolean(inspectedRecord)}
        onClose={() => setInspectedRecord(null)}
        title={inspectedRecord ? inspectedRecord.facilityName : 'Processing Record'}
        subtitle={inspectedRecord ? `Record ID: ${inspectedRecord.id}` : undefined}
        size="lg"
        footer={
          <Button variant="secondary" size="sm" onClick={() => setInspectedRecord(null)}>
            Close
          </Button>
        }
      >
        {inspectedRecord && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge status={inspectedRecord.status} />
              <span className="font-mono text-[11.5px] text-[#68777D]">
                Completed {formatTimestamp(inspectedRecord.completedAt ?? inspectedRecord.createdAt)}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg border border-[#DDE6E5] bg-[#FAFDFC] p-4">
              <div>
                <div className="text-[11.5px] text-[#68777D]">Input Weight</div>
                <div className="mt-1 font-mono text-[15px] font-semibold text-[#17242B]">
                  {formatExactKg(inspectedRecord.inputWeightKg)}
                </div>
              </div>
              <div>
                <div className="text-[11.5px] text-[#68777D]">Recycled</div>
                <div className="mt-1 font-mono text-[15px] font-semibold text-[#285B0A]">
                  {formatExactKg(inspectedRecord.recycledWeightKg)}
                </div>
              </div>
              <div>
                <div className="text-[11.5px] text-[#68777D]">Composted</div>
                <div className="mt-1 font-mono text-[15px] font-semibold text-[#0E6B66]">
                  {formatExactKg(inspectedRecord.compostedWeightKg)}
                </div>
              </div>
              <div>
                <div className="text-[11.5px] text-[#68777D]">Disposed</div>
                <div className="mt-1 font-mono text-[15px] font-semibold text-[#45565D]">
                  {formatExactKg(inspectedRecord.disposedWeightKg)}
                </div>
              </div>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-[#DDE6E5] bg-[#FFFFFF] p-4 text-[13px]">
              <div>
                <dt className="text-[11.5px] text-[#68777D]">Receipt ID</dt>
                <dd className="mt-0.5 font-mono text-[#17242B] break-all">
                  {inspectedRecord.receiptId ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[11.5px] text-[#68777D]">Task ID</dt>
                <dd className="mt-0.5 font-mono text-[#17242B] break-all">
                  {inspectedRecord.taskId ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[11.5px] text-[#68777D]">Report ID</dt>
                <dd className="mt-0.5 font-mono text-[#17242B] break-all">
                  {inspectedRecord.reportId ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[11.5px] text-[#68777D]">Facility</dt>
                <dd className="mt-0.5 font-medium text-[#17242B]">
                  {inspectedRecord.facilityName} ({inspectedRecord.facilityId})
                </dd>
              </div>
              <div>
                <dt className="text-[11.5px] text-[#68777D]">Category &amp; Process</dt>
                <dd className="mt-0.5 text-[#17242B]">
                  {formatCategoryLabel(inspectedRecord.category)} · {inspectedRecord.processType}
                </dd>
              </div>
              <div>
                <dt className="text-[11.5px] text-[#68777D]">Record Integrity</dt>
                <dd className="mt-0.5 text-[#17242B]">Immutable once completed</dd>
              </div>
            </dl>

            {(inspectedRecord.processingNotes || inspectedRecord.notes) && (
              <div className="rounded-lg border border-[#DDE6E5] bg-[#F4F7F6] p-3.5 text-[12.5px]">
                <div className="font-semibold text-[#17242B]">Processing Notes</div>
                <p className="mt-1 text-[#45565D]">
                  {inspectedRecord.processingNotes || inspectedRecord.notes}
                </p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
