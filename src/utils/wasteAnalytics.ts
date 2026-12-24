import type {
  FacilityReceipt,
  ProcessingRecord,
  WasteReport,
  Step5CollectionTask,
} from '../types/saaftrack';

export interface AdvancedWasteAnalytics {
  totalWasteReports: number;
  totalCollectedWeightKg: number;
  totalFacilityReceivedWeightKg: number;
  totalRecycledWeightKg: number;
  totalCompostedWeightKg: number;
  totalDisposedWeightKg: number;
  unprocessedReceivedWasteKg: number;
  totalWeightDiscrepancyKg: number;
  districtSummary: {district: string; reportCount: number; estimatedKg: number}[];
  categoryBreakdown: {category: string; count: number; weightKg: number}[];
  monthlyTrend: {monthKey: string; label: string; collectedKg: number; processedKg: number}[];
}

export function computeAdvancedWasteAnalytics(
  reports: WasteReport[],
  tasks: Step5CollectionTask[],
  receipts: FacilityReceipt[],
  processingRecords: ProcessingRecord[],
  filters?: {startDate?: string; endDate?: string; district?: string}
): AdvancedWasteAnalytics {
  // 1. Filter by date and district if provided
  const filteredReports = reports.filter((r) => {
    if (filters?.district && filters.district !== 'All' && r.district !== filters.district) {
      return false;
    }
    if (filters?.startDate && r.createdAt) {
      const d = r.createdAt.toDate ? r.createdAt.toDate() : new Date(r.createdAt);
      if (d < new Date(filters.startDate)) return false;
    }
    if (filters?.endDate && r.createdAt) {
      const d = r.createdAt.toDate ? r.createdAt.toDate() : new Date(r.createdAt);
      if (d > new Date(filters.endDate)) return false;
    }
    return true;
  });

  const reportIds = new Set(filteredReports.map((r) => r.id));

  // Filter tasks, receipts, processing records linked to filtered reports or matching filters
  const filteredTasks = tasks.filter((t) => {
    if (filters?.district && filters.district !== 'All' && t.district !== filters.district) {
      return false;
    }
    if (reportIds.size > 0 && !reportIds.has(t.reportId)) {
      return false;
    }
    return true;
  });
  const taskIds = new Set(filteredTasks.map((t) => t.id));

  const filteredReceipts = receipts.filter((rc) => {
    if (taskIds.size > 0 && !taskIds.has(rc.taskId)) return false;
    return true;
  });
  const receiptIds = new Set(filteredReceipts.map((rc) => rc.id));

  const filteredProcessing = processingRecords.filter((pr) => {
    if (receiptIds.size > 0 && pr.receiptId && !receiptIds.has(pr.receiptId)) return false;
    return true;
  });

  // 1. Total Waste Reports
  const totalWasteReports = filteredReports.length;

  // 2. Total Collected Weight (kg)
  const totalCollectedWeightKg = filteredTasks.reduce(
    (sum, t) => sum + (typeof t.collectedWeightKg === 'number' && Number.isFinite(t.collectedWeightKg) ? t.collectedWeightKg : 0),
    0
  );

  // 3. Total Facility Received Weight (kg)
  const totalFacilityReceivedWeightKg = filteredReceipts
    .filter((rc) => rc.status === 'Received')
    .reduce(
      (sum, rc) => sum + (typeof rc.receivedWeightKg === 'number' && Number.isFinite(rc.receivedWeightKg) ? rc.receivedWeightKg : 0),
      0
    );

  // 4, 5, 6. Finalized Recycled, Composted, Disposed from valid processing records only
  const validProcessing = filteredProcessing.filter((pr) => pr.status === 'Processed');
  const totalRecycledWeightKg = validProcessing.reduce(
    (sum, pr) => sum + (Number.isFinite(pr.recycledWeightKg) ? pr.recycledWeightKg : 0),
    0
  );
  const totalCompostedWeightKg = validProcessing.reduce(
    (sum, pr) => sum + (Number.isFinite(pr.compostedWeightKg) ? pr.compostedWeightKg : 0),
    0
  );
  const totalDisposedWeightKg = validProcessing.reduce(
    (sum, pr) => sum + (Number.isFinite(pr.disposedWeightKg) ? pr.disposedWeightKg : 0),
    0
  );

  // 7. Unprocessed Received Waste (kg): received receipts without completed processing records
  const processedReceiptIds = new Set(validProcessing.map((pr) => pr.receiptId).filter(Boolean));
  const unprocessedReceivedWasteKg = filteredReceipts
    .filter((rc) => rc.status === 'Received' && !processedReceiptIds.has(rc.id))
    .reduce((sum, rc) => sum + (Number.isFinite(rc.receivedWeightKg) ? rc.receivedWeightKg : 0), 0);

  // 8. Total Weight Discrepancy (kg): pickup vs received differences using linked task and receipt records
  const tasksById = new Map(filteredTasks.map((t) => [t.id, t]));
  let totalWeightDiscrepancyKg = 0;
  for (const rc of filteredReceipts) {
    if (rc.status === 'Received' && rc.taskId && rc.receivedWeightKg) {
      const t = tasksById.get(rc.taskId);
      if (t && typeof t.collectedWeightKg === 'number') {
        totalWeightDiscrepancyKg += Math.abs(rc.receivedWeightKg - t.collectedWeightKg);
      }
    }
  }

  // District-wise report summary
  const districtMap = new Map<string, {reportCount: number; estimatedKg: number}>();
  for (const r of filteredReports) {
    const d = r.district || 'Unassigned';
    const cur = districtMap.get(d) ?? {reportCount: 0, estimatedKg: 0};
    districtMap.set(d, {
      reportCount: cur.reportCount + 1,
      estimatedKg: cur.estimatedKg + (r.estimatedWeightKg || 0),
    });
  }
  const districtSummary = Array.from(districtMap.entries()).map(([district, val]) => ({
    district,
    ...val,
  }));

  // Waste category breakdown
  const categoryMap = new Map<string, {count: number; weightKg: number}>();
  for (const r of filteredReports) {
    const cat = r.category || 'other';
    const cur = categoryMap.get(cat) ?? {count: 0, weightKg: 0};
    categoryMap.set(cat, {
      count: cur.count + 1,
      weightKg: cur.weightKg + (r.estimatedWeightKg || 0),
    });
  }
  const categoryBreakdown = Array.from(categoryMap.entries()).map(([category, val]) => ({
    category,
    ...val,
  }));

  // Monthly collection and processing trend
  const monthMap = new Map<string, {collectedKg: number; processedKg: number}>();
  for (const t of filteredTasks) {
    if (t.collectedAt && typeof t.collectedWeightKg === 'number') {
      const d = t.collectedAt.toDate ? t.collectedAt.toDate() : new Date(t.collectedAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const cur = monthMap.get(key) ?? {collectedKg: 0, processedKg: 0};
      monthMap.set(key, {...cur, collectedKg: cur.collectedKg + t.collectedWeightKg});
    }
  }
  for (const pr of validProcessing) {
    if (pr.completedAt) {
      const d = pr.completedAt.toDate ? pr.completedAt.toDate() : new Date(pr.completedAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const cur = monthMap.get(key) ?? {collectedKg: 0, processedKg: 0};
      const totalOut = (pr.recycledWeightKg || 0) + (pr.compostedWeightKg || 0) + (pr.disposedWeightKg || 0);
      monthMap.set(key, {...cur, processedKg: cur.processedKg + totalOut});
    }
  }
  const monthlyTrend = Array.from(monthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, val]) => ({
      monthKey,
      label: monthKey,
      ...val,
    }));

  return {
    totalWasteReports,
    totalCollectedWeightKg: Number(totalCollectedWeightKg.toFixed(3)),
    totalFacilityReceivedWeightKg: Number(totalFacilityReceivedWeightKg.toFixed(3)),
    totalRecycledWeightKg: Number(totalRecycledWeightKg.toFixed(3)),
    totalCompostedWeightKg: Number(totalCompostedWeightKg.toFixed(3)),
    totalDisposedWeightKg: Number(totalDisposedWeightKg.toFixed(3)),
    unprocessedReceivedWasteKg: Number(unprocessedReceivedWasteKg.toFixed(3)),
    totalWeightDiscrepancyKg: Number(totalWeightDiscrepancyKg.toFixed(3)),
    districtSummary,
    categoryBreakdown,
    monthlyTrend,
  };
}
