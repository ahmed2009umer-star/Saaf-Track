import {useMemo, useState, type FormEvent} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  PackageCheck,
  Plus,
  Scale,
  ShieldCheck,
  Truck,
  Warehouse,
} from 'lucide-react';
import type {
  Facility,
  FacilityReceipt,
  FacilityType,
  ReceiptStatus,
  UserProfile,
  UserRole,
} from '../../types/saaftrack';
import {FACILITY_TYPES, KARACHI_DISTRICTS, REPORT_CATEGORY_LABELS} from '../../utils/constants';
import {
  computeWeightDifferenceKg,
  filterIncomingDeliveriesForOperator,
  formatWeightDiscrepancy,
  getAuthorizedFacilityIds,
  validateFacilityDeliveryReceiving,
} from '../../utils/facilityReceiving';
import {formatKg, formatTimestamp} from '../../utils/metrics';
import type {Step5CollectionTask} from '../../utils/wasteWorkflow';
import {Button} from '../ui/Button';
import {Card, CardHeader, MetricCard} from '../ui/Card';
import {DataTable, type DataTableColumn} from '../ui/DataTable';
import {EmptyState, LoadingSkeleton} from '../ui/FeedbackStates';
import {Input, Select, Textarea} from '../ui/FormControls';
import {Modal} from '../ui/Modal';
import {StatusBadge} from '../ui/StatusBadge';

interface TransferStationsViewProps {
  userRole: UserRole;
  currentUserUid: string;
  currentEmailVerified: boolean;
  currentIsActive: boolean;
  assignedFacilityId?: string;
  facilities: Facility[];
  tasks: Step5CollectionTask[];
  receipts: FacilityReceipt[];
  operators: UserProfile[];
  loading: boolean;
  onCreateFacility: (params: {
    name: string;
    type: FacilityType;
    district: string;
    area: string;
    addressDescription: string;
    capacityKg: number;
    operatorUserId?: string;
    operatorName?: string;
  }) => Promise<void>;
  onConfirmDelivery: (params: {
    taskId: string;
    receivedWeightKg: string;
    receiptNote?: string;
  }) => Promise<void>;
  onConfirmReceipt: (params: {
    receiptId: string;
    status: ReceiptStatus;
    receivedWeightKg?: number;
    receiptNote?: string;
  }) => Promise<void>;
}

function formatExactKg(value?: number): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return `${Number(value.toFixed(2)).toLocaleString('en-US')} kg`;
}

export function TransferStationsView({
  userRole,
  currentUserUid,
  currentEmailVerified,
  currentIsActive,
  assignedFacilityId,
  facilities,
  tasks,
  receipts,
  operators,
  loading,
  onCreateFacility,
  onConfirmDelivery,
  onConfirmReceipt,
}: TransferStationsViewProps) {
  const [facModalOpen, setFacModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<FacilityType>('Transfer Station');
  const [district, setDistrict] = useState<string>('South');
  const [area, setArea] = useState('');
  const [addressDescription, setAddressDescription] = useState('');
  const [capacityKg, setCapacityKg] = useState('50000');
  const [operatorUid, setOperatorUid] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /* Step 7 Receive Delivery modal state */
  const [selectedDelivery, setSelectedDelivery] = useState<Step5CollectionTask | null>(null);
  const [deliveryWeightKg, setDeliveryWeightKg] = useState('');
  const [deliveryNote, setDeliveryNote] = useState('');
  const [deliveryError, setDeliveryError] = useState<string | null>(null);

  /* Legacy receipt detail/confirm modal state */
  const [selectedReceipt, setSelectedReceipt] = useState<FacilityReceipt | null>(null);
  const [receivedWeightKg, setReceivedWeightKg] = useState('');
  const [receiptNote, setReceiptNote] = useState('');
  const [receiptError, setReceiptError] = useState<string | null>(null);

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
    for (const fac of facilities) {
      map.set(fac.id, fac);
    }
    return map;
  }, [facilities]);

  const incomingDeliveries = useMemo(
    () =>
      userRole === 'facility_operator'
        ? filterIncomingDeliveriesForOperator(actorContext, tasks, facilities)
        : [],
    [userRole, actorContext, tasks, facilities]
  );

  const confirmedOperatorReceipts = useMemo(() => {
    if (userRole !== 'facility_operator') return receipts;
    return receipts.filter(
      (rc) =>
        rc.operatorUid === currentUserUid ||
        rc.operatorId === currentUserUid ||
        authorizedFacilityIds.has(rc.facilityId)
    );
  }, [userRole, receipts, currentUserUid, authorizedFacilityIds]);

  const totalConfirmedReceivedKg = useMemo(
    () =>
      confirmedOperatorReceipts
        .filter((r) => r.status === 'Received' && typeof r.receivedWeightKg === 'number')
        .reduce((sum, r) => sum + (r.receivedWeightKg ?? 0), 0),
    [confirmedOperatorReceipts]
  );

  const openReceiveDeliveryModal = (delivery: Step5CollectionTask) => {
    setSelectedDelivery(delivery);
    /* Do NOT copy collector collectedWeightKg into receivedWeightKg */
    setDeliveryWeightKg('');
    setDeliveryNote('');
    setDeliveryError(null);
  };

  const livePreviewDifference = useMemo(() => {
    if (!selectedDelivery || typeof selectedDelivery.collectedWeightKg !== 'number') {
      return null;
    }
    const raw = deliveryWeightKg.trim();
    if (!raw) return null;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) return null;
    return formatWeightDiscrepancy(
      computeWeightDifferenceKg(selectedDelivery.collectedWeightKg, Number(parsed.toFixed(2)))
    );
  }, [selectedDelivery, deliveryWeightKg]);

  const handleConfirmDeliverySubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedDelivery) return;
    const targetFac = selectedDelivery.targetFacilityId
      ? facilityMap.get(selectedDelivery.targetFacilityId)
      : undefined;
    const check = validateFacilityDeliveryReceiving({
      actor: actorContext,
      task: selectedDelivery,
      facility: targetFac,
      existingReceipts: receipts,
      input: {
        receivedWeightKg: deliveryWeightKg,
        receiptNote: deliveryNote,
      },
    });
    if (!check.valid) {
      setDeliveryError(check.error || 'Enter a valid actual received weight in kilograms.');
      return;
    }

    setBusy(true);
    setDeliveryError(null);
    try {
      await onConfirmDelivery({
        taskId: selectedDelivery.id,
        receivedWeightKg: deliveryWeightKg,
        receiptNote: deliveryNote,
      });
      setSelectedDelivery(null);
    } catch (err) {
      setDeliveryError(err instanceof Error ? err.message : 'Unable to confirm delivery.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddFacility = async (e: FormEvent) => {
    e.preventDefault();
    const cap = Number(capacityKg);
    if (!name.trim() || !area.trim() || addressDescription.trim().length < 3 || !Number.isFinite(cap) || cap < 1) {
      setFormError('Complete all required facility fields with a valid capacity in kg.');
      return;
    }
    const chosenOp = operators.find((o) => o.uid === operatorUid);
    setBusy(true);
    setFormError(null);
    try {
      await onCreateFacility({
        name: name.trim(),
        type,
        district,
        area: area.trim(),
        addressDescription: addressDescription.trim(),
        capacityKg: cap,
        operatorUserId: chosenOp?.uid,
        operatorName: chosenOp?.displayName,
      });
      setFacModalOpen(false);
      setName('');
      setArea('');
      setAddressDescription('');
      setOperatorUid('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save facility.');
    } finally {
      setBusy(false);
    }
  };

  const handleReceiptDecision = async (status: ReceiptStatus) => {
    if (!selectedReceipt || selectedReceipt.status !== 'Pending') return;
    let weight: number | undefined;
    if (status === 'Received') {
      const parsed = Number(receivedWeightKg);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setReceiptError('Enter the confirmed received weight in kilograms.');
        return;
      }
      weight = parsed;
    }
    setBusy(true);
    setReceiptError(null);
    try {
      await onConfirmReceipt({
        receiptId: selectedReceipt.id,
        status,
        receivedWeightKg: weight,
        receiptNote,
      });
      setSelectedReceipt(null);
    } catch (err) {
      setReceiptError(err instanceof Error ? err.message : 'Unable to update receipt.');
    } finally {
      setBusy(false);
    }
  };

  const incomingDeliveryColumns: DataTableColumn<Step5CollectionTask>[] = [
    {
      key: 'id',
      header: 'Task / Report ID',
      render: (row) => (
        <div className="whitespace-nowrap">
          <div className="font-mono text-[12px] font-medium text-[#101D24]">{row.id.slice(0, 16)}</div>
          <div className="font-mono text-[11px] text-[#68777D]">{row.reportId.slice(0, 14)}</div>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (row) => (
        <span className="font-medium text-[#17242B] whitespace-nowrap">
          {REPORT_CATEGORY_LABELS[row.wasteCategory] ?? row.wasteCategory}
        </span>
      ),
    },
    {
      key: 'area',
      header: 'Area & District',
      render: (row) => (
        <div>
          <div className="text-[#17242B]">{row.area}</div>
          <div className="text-[12px] text-[#68777D]">District {row.district}</div>
        </div>
      ),
    },
    {
      key: 'weight',
      header: 'Pickup Weight',
      align: 'right',
      render: (row) => (
        <span className="font-mono text-[12.5px] font-medium text-[#17242B] tabular-nums whitespace-nowrap">
          {formatExactKg(row.collectedWeightKg)}
        </span>
      ),
    },
    {
      key: 'vehicle',
      header: 'Vehicle',
      render: (row) => (
        <span className="font-mono text-[12px] text-[#45565D] whitespace-nowrap">
          {row.vehicleLabel || '—'}
        </span>
      ),
    },
    {
      key: 'transitStartedAt',
      header: 'In Transit Since',
      render: (row) => (
        <span className="font-mono text-[11.5px] text-[#68777D] whitespace-nowrap">
          {formatTimestamp(row.transitStartedAt ?? row.collectedAt)}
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
          leftIcon={<PackageCheck className="h-3.5 w-3.5" />}
          onClick={(e) => {
            e.stopPropagation();
            openReceiveDeliveryModal(row);
          }}
        >
          Receive Delivery
        </Button>
      ),
    },
  ];

  const receiptColumns: DataTableColumn<FacilityReceipt>[] = [
    {
      key: 'id',
      header: 'Receipt / Task',
      render: (row) => (
        <div className="whitespace-nowrap">
          <div className="font-mono text-[12px] font-medium text-[#101D24]">{row.id.slice(0, 18)}</div>
          <div className="font-mono text-[11px] text-[#68777D]">
            {row.taskId.slice(0, 16)}
            {row.reportId ? ` · ${row.reportId.slice(0, 10)}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'facility',
      header: 'Facility',
      render: (row) => (
        <div>
          <div className="font-medium text-[#17242B]">{row.facilityName}</div>
          <div className="text-[12px] text-[#68777D]">
            {REPORT_CATEGORY_LABELS[row.category as keyof typeof REPORT_CATEGORY_LABELS] ?? row.category}
          </div>
        </div>
      ),
    },
    {
      key: 'collected',
      header: 'Collected (kg)',
      align: 'right',
      render: (row) => <span className="font-mono text-[12.5px]">{formatExactKg(row.collectedWeightKg)}</span>,
    },
    {
      key: 'received',
      header: 'Received (kg)',
      align: 'right',
      render: (row) => (
        <span className="font-mono text-[12.5px] font-medium text-[#0E6B66]">
          {formatExactKg(row.receivedWeightKg)}
        </span>
      ),
    },
    {
      key: 'diff',
      header: 'Difference',
      render: (row) => (
        <span className="font-mono text-[12px] text-[#45565D] whitespace-nowrap">
          {formatWeightDiscrepancy(row.weightDifferenceKg).label}
        </span>
      ),
    },
    {
      key: 'receivedAt',
      header: 'Timestamp',
      render: (row) => (
        <span className="font-mono text-[11.5px] text-[#68777D] whitespace-nowrap">
          {formatTimestamp(row.receivedAt ?? row.createdAt)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
  ];

  const selectedDeliveryFacility = selectedDelivery?.targetFacilityId
    ? facilityMap.get(selectedDelivery.targetFacilityId)
    : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[22px] font-semibold tracking-tight text-[#17242B]">
            {userRole === 'facility_operator'
              ? 'Facility Receiving & Weight Verification'
              : 'Transfer Stations & Facilities'}
          </h2>
          <p className="mt-1 text-[13.5px] text-[#68777D]">
            {userRole === 'facility_operator'
              ? 'Weigh incoming in-transit deliveries assigned to your authorized facility and issue immutable receipts'
              : 'Registered waste facilities and inbound delivery receipts tracked in kilograms'}
          </p>
        </div>
        {userRole === 'admin' ? (
          <Button
            variant="primary"
            size="md"
            leftIcon={<Plus className="h-4 w-4 text-[#A6F56B]" />}
            onClick={() => setFacModalOpen(true)}
          >
            Register Facility
          </Button>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#39D5CB]/60 bg-[#E8FAF8] px-2.5 py-1 text-[12px] font-medium text-[#0E6B66]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Authorized Operator Gate
          </span>
        )}
      </div>

      {/* Step 7 Facility Operator Summary KPIs */}
      {userRole === 'facility_operator' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <MetricCard
            label="Incoming Deliveries"
            value={String(incomingDeliveries.length)}
            helperText="in transit to your facility"
            accent="golden"
            icon={<Truck className="h-4 w-4" />}
          />
          <MetricCard
            label="Confirmed Receipts"
            value={String(confirmedOperatorReceipts.filter((r) => r.status === 'Received').length)}
            helperText="finalized and immutable"
            accent="teal"
            icon={<CheckCircle2 className="h-4 w-4" />}
          />
          <MetricCard
            label="Facility-Verified Weight"
            value={formatExactKg(totalConfirmedReceivedKg)}
            helperText="measured at receiving scale"
            accent="lime"
            icon={<Scale className="h-4 w-4" />}
          />
        </div>
      )}

      {/* Facilities Grid */}
      {loading ? (
        <Card><LoadingSkeleton rows={3} /></Card>
      ) : facilities.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Warehouse className="h-5 w-5" />}
            title="No facilities registered"
            description={
              userRole === 'admin'
                ? 'Register your first transfer station, sorting center, recycling, composting, or disposal site.'
                : 'No active facility is currently assigned to your operator account.'
            }
            actionLabel={userRole === 'admin' ? 'Register Facility' : undefined}
            onAction={userRole === 'admin' ? () => setFacModalOpen(true) : undefined}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {facilities.map((fac) => (
            <Card key={fac.id} padding="md" className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-[11.5px] text-[#68777D]">{fac.id} · {fac.type}</div>
                  <h3 className="text-[15px] font-semibold text-[#17242B]">{fac.name}</h3>
                </div>
                <StatusBadge status={fac.isActive ? 'Active' : 'Cancelled'} />
              </div>
              <div className="text-[12.5px] text-[#68777D]">
                {fac.area} · District {fac.district} — {fac.addressDescription}
              </div>
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#EAF0F0] text-[12.5px]">
                <div>
                  <div className="text-[#68777D]">Capacity</div>
                  <div className="font-mono font-semibold text-[#17242B]">{formatKg(fac.capacityKg)}</div>
                </div>
                <div>
                  <div className="text-[#68777D]">Assigned Operator</div>
                  <div className="font-medium text-[#17242B] truncate">
                    {fac.operatorName ?? 'Unassigned'}
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Step 7 Incoming Deliveries Queue for Facility Operators */}
      {userRole === 'facility_operator' && (
        <Card padding="none">
          <div className="px-5 pt-5 pb-3">
            <CardHeader
              title="Incoming In-Transit Deliveries"
              subtitle="Only loads currently marked In Transit for your authorized facility are listed here"
              className="mb-0"
            />
          </div>
          {loading ? (
            <LoadingSkeleton rows={3} />
          ) : (
            <DataTable
              caption="Incoming in-transit deliveries assigned to this facility"
              columns={incomingDeliveryColumns}
              rows={incomingDeliveries}
              onRowClick={openReceiveDeliveryModal}
              emptyState={
                <EmptyState
                  icon={<Truck className="h-5 w-5" />}
                  title="No incoming deliveries in transit"
                  description="Deliveries appear here once a collector confirms pickup and marks transport In Transit toward your facility."
                />
              }
            />
          )}
        </Card>
      )}

      {/* Finalized Facility Receipts */}
      <Card padding="none">
        <div className="px-5 pt-5 pb-3">
          <CardHeader
            title="Facility Delivery Receipts"
            subtitle={
              userRole === 'facility_operator'
                ? 'Finalized delivery confirmations for your facility (read-only once received)'
                : 'Confirmed inbound delivery receipts across facilities'
            }
            className="mb-0"
          />
        </div>
        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : (
          <DataTable
            caption="Facility delivery receipts"
            columns={receiptColumns}
            rows={confirmedOperatorReceipts}
            onRowClick={(rc) => {
              setSelectedReceipt(rc);
              setReceivedWeightKg('');
              setReceiptNote(rc.receiptNote ?? '');
              setReceiptError(null);
            }}
            emptyState={
              <EmptyState
                icon={<Warehouse className="h-5 w-5" />}
                title="No facility receipts recorded yet"
                description="Completed facility receiving confirmations will appear here automatically."
              />
            }
          />
        )}
      </Card>

      {/* Register Facility Modal (Admin only) */}
      <Modal
        open={facModalOpen}
        onClose={() => !busy && setFacModalOpen(false)}
        title="Register Waste Facility"
        footer={
          <>
            <Button variant="secondary" onClick={() => setFacModalOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="create-facility-form" disabled={busy}>
              {busy ? 'Saving...' : 'Save Facility'}
            </Button>
          </>
        }
      >
        <form id="create-facility-form" onSubmit={handleAddFacility} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-[#E8ABA9] bg-[#FDECEB] px-3 py-2 text-[12.5px] text-[#A9322E]">
              {formError}
            </div>
          )}
          <Input label="Facility Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Korangi Transfer Station" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Facility Type"
              value={type}
              onChange={(e) => setType(e.target.value as FacilityType)}
              options={FACILITY_TYPES.map((t) => ({value: t, label: t}))}
            />
            <Select
              label="District"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              options={KARACHI_DISTRICTS.map((d) => ({value: d, label: `District ${d}`}))}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Area" value={area} onChange={(e) => setArea(e.target.value)} placeholder="e.g., Sector 15" />
            <Input label="Capacity (kg)" type="number" min={1} value={capacityKg} onChange={(e) => setCapacityKg(e.target.value)} />
          </div>
          <Input label="Address / Location Description" value={addressDescription} onChange={(e) => setAddressDescription(e.target.value)} placeholder="Gate road or plot description" />
          <Select
            label="Assigned Operator (Optional)"
            value={operatorUid}
            onChange={(e) => setOperatorUid(e.target.value)}
            options={[
              {value: '', label: 'Unassigned'},
              ...operators.map((op) => ({value: op.uid, label: `${op.displayName} (${op.email})`})),
            ]}
          />
        </form>
      </Modal>

      {/* Step 7 Receive Delivery Modal */}
      <Modal
        open={Boolean(selectedDelivery)}
        onClose={() => !busy && setSelectedDelivery(null)}
        title="Receive Delivery & Verify Weight"
        subtitle={selectedDelivery ? `Task ${selectedDelivery.id} · Report ${selectedDelivery.reportId}` : undefined}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setSelectedDelivery(null)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="lime" type="submit" form="receive-delivery-form" disabled={busy}>
              {busy ? 'Confirming Delivery...' : 'Confirm Delivery'}
            </Button>
          </>
        }
      >
        {selectedDelivery && (
          <form id="receive-delivery-form" onSubmit={handleConfirmDeliverySubmit} noValidate className="space-y-4">
            {deliveryError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[#E8ABA9] bg-[#FDECEB] px-3 py-2 text-[12.5px] text-[#A9322E]"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{deliveryError}</span>
              </div>
            )}

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-[#DDE6E5] bg-[#FAFDFC] p-3.5 text-[12.5px]">
              <div>
                <dt className="text-[#68777D]">Destination Facility</dt>
                <dd className="mt-0.5 font-medium text-[#17242B]">
                  {selectedDeliveryFacility?.name ?? selectedDelivery.targetFacilityId}
                </dd>
              </div>
              <div>
                <dt className="text-[#68777D]">Waste Category</dt>
                <dd className="mt-0.5 font-medium text-[#17242B]">
                  {REPORT_CATEGORY_LABELS[selectedDelivery.wasteCategory] ?? selectedDelivery.wasteCategory}
                </dd>
              </div>
              <div>
                <dt className="text-[#68777D]">Origin Area &amp; District</dt>
                <dd className="mt-0.5 text-[#17242B]">
                  {selectedDelivery.area} · District {selectedDelivery.district}
                </dd>
              </div>
              <div>
                <dt className="text-[#68777D]">Collector Vehicle</dt>
                <dd className="mt-0.5 font-mono text-[#17242B]">
                  {selectedDelivery.vehicleLabel || 'Not specified'}
                </dd>
              </div>
              <div>
                <dt className="text-[#68777D]">Transportation Timestamp</dt>
                <dd className="mt-0.5 font-mono text-[#17242B]">
                  {formatTimestamp(selectedDelivery.transitStartedAt ?? selectedDelivery.collectedAt)}
                </dd>
              </div>
              <div>
                <dt className="text-[#68777D]">Collector Pickup Weight</dt>
                <dd className="mt-0.5 font-mono font-semibold text-[#17242B]">
                  {formatExactKg(selectedDelivery.collectedWeightKg)}
                </dd>
              </div>
            </dl>

            <Input
              label="Actual Received Weight (kg) *"
              type="number"
              min="0.01"
              max="500000"
              step="0.01"
              placeholder="Measure at facility gate and enter weight in kg"
              value={deliveryWeightKg}
              onChange={(e) => {
                setDeliveryWeightKg(e.target.value);
                if (deliveryError) setDeliveryError(null);
              }}
              disabled={busy}
              required
            />

            {livePreviewDifference && (
              <div className="rounded-lg border border-[#DDE6E5] bg-[#FFFFFF] px-3.5 py-2.5 text-[12.5px] flex flex-wrap items-center justify-between gap-2">
                <span className="text-[#68777D]">Calculated Weight Difference (Pickup − Received)</span>
                <span className="font-mono font-medium text-[#17242B]">{livePreviewDifference.label}</span>
              </div>
            )}

            <Textarea
              label="Receiving Notes (Optional)"
              rows={2}
              maxLength={500}
              placeholder="Scale reference, load condition, moisture or container remarks..."
              value={deliveryNote}
              onChange={(e) => setDeliveryNote(e.target.value)}
              disabled={busy}
            />

            <p className="text-[11.5px] text-[#68777D]">
              Confirming delivery creates an immutable receipt, preserves both collector and facility
              weights, and updates the linked task and waste report to <strong>Facility Received</strong>.
            </p>
          </form>
        )}
      </Modal>

      {/* Receipt Inspection / Legacy Pending Modal */}
      <Modal
        open={Boolean(selectedReceipt)}
        onClose={() => !busy && setSelectedReceipt(null)}
        title={selectedReceipt ? `${selectedReceipt.id} · ${selectedReceipt.facilityName}` : 'Receipt'}
        footer={
          <>
            {selectedReceipt?.status === 'Pending' && (
              <>
                <Button variant="danger" disabled={busy} onClick={() => handleReceiptDecision('Rejected')}>
                  Reject Delivery
                </Button>
                <Button variant="lime" disabled={busy} onClick={() => handleReceiptDecision('Received')}>
                  Confirm Received
                </Button>
              </>
            )}
            <Button variant="secondary" onClick={() => setSelectedReceipt(null)} disabled={busy}>
              Close
            </Button>
          </>
        }
      >
        {selectedReceipt && (
          <div className="space-y-4">
            {receiptError && (
              <div className="rounded-lg border border-[#E8ABA9] bg-[#FDECEB] px-3 py-2 text-[12.5px] text-[#A9322E]">
                {receiptError}
              </div>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-[13px] rounded-lg bg-[#F4F7F6] border border-[#DDE6E5] p-3">
              <div>
                <div className="text-[11.5px] text-[#68777D]">Collected Weight</div>
                <div className="font-mono font-semibold text-[#17242B]">
                  {formatExactKg(selectedReceipt.collectedWeightKg)}
                </div>
              </div>
              <div>
                <div className="text-[11.5px] text-[#68777D]">Received Weight</div>
                <div className="font-mono font-semibold text-[#0E6B66]">
                  {formatExactKg(selectedReceipt.receivedWeightKg)}
                </div>
              </div>
              <div>
                <div className="text-[11.5px] text-[#68777D]">Status</div>
                <div className="mt-0.5"><StatusBadge status={selectedReceipt.status} /></div>
              </div>
            </div>
            {selectedReceipt.weightDifferenceKg !== undefined && (
              <div className="rounded-lg border border-[#DDE6E5] bg-[#FFFFFF] px-3.5 py-2.5 text-[12.5px] flex items-center justify-between gap-2">
                <span className="text-[#68777D]">Weight Difference</span>
                <span className="font-mono font-medium text-[#17242B]">
                  {formatWeightDiscrepancy(selectedReceipt.weightDifferenceKg).label}
                </span>
              </div>
            )}
            {selectedReceipt.receiptNote && selectedReceipt.status !== 'Pending' && (
              <div className="rounded-lg border border-[#DDE6E5] bg-[#FAFDFC] px-3.5 py-2.5 text-[12.5px]">
                <div className="font-semibold text-[#17242B]">Receiving Notes</div>
                <p className="mt-0.5 text-[#45565D]">{selectedReceipt.receiptNote}</p>
              </div>
            )}
            {selectedReceipt.status === 'Pending' && (
              <>
                <Input
                  label="Confirmed Received Weight (kg)"
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="Enter measured received weight in kg"
                  value={receivedWeightKg}
                  onChange={(e) => setReceivedWeightKg(e.target.value)}
                />
                <Textarea
                  label="Receipt Note (Optional)"
                  rows={2}
                  value={receiptNote}
                  onChange={(e) => setReceiptNote(e.target.value)}
                />
              </>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
