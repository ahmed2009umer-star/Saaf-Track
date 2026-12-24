import {useMemo, useState} from 'react';
import {
  BarChart3,
  Calendar,
  Filter,
  MapPin,
  PieChart,
  RefreshCw,
  Scale,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart as RechartsPieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  CollectionTask,
  FacilityReceipt,
  ProcessingRecord,
  WasteReport,
} from '../../types/saaftrack';
import {KARACHI_DISTRICTS, REPORT_CATEGORY_LABELS} from '../../utils/constants';
import {computeAdvancedWasteAnalytics} from '../../utils/wasteAnalytics';
import {Button} from '../ui/Button';
import {Card, CardHeader, MetricCard} from '../ui/Card';
import {DataTable, type DataTableColumn} from '../ui/DataTable';
import {EmptyState} from '../ui/FeedbackStates';
import {Input, Select} from '../ui/FormControls';

interface WasteAnalyticsViewProps {
  reports: WasteReport[];
  tasks: CollectionTask[];
  receipts: FacilityReceipt[];
  processingRecords: ProcessingRecord[];
}

function formatExactKg(value?: number): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '0 kg';
  return `${Number(value.toFixed(3)).toLocaleString('en-US')} kg`;
}

function formatCategoryLabel(category: string): string {
  return REPORT_CATEGORY_LABELS[category as keyof typeof REPORT_CATEGORY_LABELS] ?? category;
}

const DISTRIBUTION_COLORS = ['#285B0A', '#0E6B66', '#39D5CB', '#45565D', '#D97706', '#9333EA', '#DC2626'];

export function WasteAnalyticsView({
  reports,
  tasks,
  receipts,
  processingRecords,
}: WasteAnalyticsViewProps) {
  const [districtFilter, setDistrictFilter] = useState('All');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const analytics = useMemo(
    () =>
      computeAdvancedWasteAnalytics(reports, tasks, receipts, processingRecords, {
        district: districtFilter,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      }),
    [reports, tasks, receipts, processingRecords, districtFilter, startDate, endDate]
  );

  const distributionData = [
    {name: 'Recycled', weightKg: analytics.totalRecycledWeightKg},
    {name: 'Composted', weightKg: analytics.totalCompostedWeightKg},
    {name: 'Disposed', weightKg: analytics.totalDisposedWeightKg},
  ].filter((d) => d.weightKg > 0);

  const categoryChartData = analytics.categoryBreakdown.map((c) => ({
    name: formatCategoryLabel(c.category),
    weightKg: c.weightKg,
    count: c.count,
  }));

  const districtChartData = analytics.districtSummary.map((d) => ({
    name: d.district,
    reports: d.reportCount,
    estimatedKg: d.estimatedKg,
  }));

  const hasAnyData =
    analytics.totalWasteReports > 0 ||
    analytics.totalCollectedWeightKg > 0 ||
    analytics.totalFacilityReceivedWeightKg > 0 ||
    analytics.totalProcessedKg > 0;

  const handleResetFilters = () => {
    setDistrictFilter('All');
    setStartDate('');
    setEndDate('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[22px] font-semibold tracking-tight text-[#17242B]">
            Citywide Waste Analytics
          </h2>
          <p className="mt-1 text-[13.5px] text-[#68777D]">
            Real-data-driven intelligence platform compiled strictly from live Firestore records across Karachi
          </p>
        </div>
        {(districtFilter !== 'All' || startDate || endDate) && (
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={handleResetFilters}
          >
            Reset Filters
          </Button>
        )}
      </div>

      {/* Basic Date and District Filters Card */}
      <Card padding="sm">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-[13px] font-medium text-[#17242B] mr-2">
            <Filter className="h-4 w-4 text-[#0E6B66]" />
            <span>Filters:</span>
          </div>
          <div className="w-[180px]">
            <Select
              label=""
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              options={[
                {value: 'All', label: 'All Districts'},
                ...KARACHI_DISTRICTS.map((d) => ({value: d, label: `District ${d}`})),
              ]}
            />
          </div>
          <div className="w-[160px]">
            <Input
              type="date"
              label=""
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              placeholder="Start Date"
            />
          </div>
          <div className="w-[160px]">
            <Input
              type="date"
              label=""
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              placeholder="End Date"
            />
          </div>
        </div>
      </Card>

      {/* Eight KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Total Waste Reports"
          value={String(analytics.totalWasteReports)}
          helperText="submitted citizen reports"
          accent="deep"
          icon={<BarChart3 className="h-4 w-4" />}
        />
        <MetricCard
          label="Total Collected Weight"
          value={formatExactKg(analytics.totalCollectedWeightKg)}
          helperText="verified collector pickups"
          accent="teal"
          icon={<Scale className="h-4 w-4" />}
        />
        <MetricCard
          label="Facility Received Weight"
          value={formatExactKg(analytics.totalFacilityReceivedWeightKg)}
          helperText="weighed at destination"
          accent="golden"
          icon={<MapPin className="h-4 w-4" />}
        />
        <MetricCard
          label="Total Recycled Weight"
          value={formatExactKg(analytics.totalRecycledWeightKg)}
          helperText="confirmed recycling output"
          accent="lime"
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <MetricCard
          label="Total Composted Weight"
          value={formatExactKg(analytics.totalCompostedWeightKg)}
          helperText="organic recovery output"
          accent="teal"
          icon={<BarChart3 className="h-4 w-4" />}
        />
        <MetricCard
          label="Total Disposed Weight"
          value={formatExactKg(analytics.totalDisposedWeightKg)}
          helperText="sent to engineered disposal"
          accent="deep"
          icon={<BarChart3 className="h-4 w-4" />}
        />
        <MetricCard
          label="Unprocessed Received"
          value={formatExactKg(analytics.unprocessedReceivedWasteKg)}
          helperText="received awaiting processing"
          accent="golden"
          icon={<Scale className="h-4 w-4" />}
        />
        <MetricCard
          label="Total Weight Discrepancy"
          value={formatExactKg(analytics.totalWeightDiscrepancyKg)}
          helperText="pickup vs received variance"
          accent="deep"
          icon={<Scale className="h-4 w-4" />}
        />
      </div>

      {!hasAnyData && (
        <EmptyState
          icon={<BarChart3 className="h-6 w-6" />}
          title="No analytics records found"
          description="Live metrics and charts populate automatically as citizen reports, collection tasks, facility receipts, and processing records are logged."
        />
      )}

      {/* Charts Section */}
      {hasAnyData && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Recycling / Composting / Disposal Distribution Chart */}
          <Card>
            <CardHeader
              title="Recycling &amp; Disposal Distribution"
              subtitle="Proportion of finalized processed waste streams (kg)"
            />
            {distributionData.length === 0 ? (
              <EmptyState
                icon={<PieChart className="h-5 w-5" />}
                title="No processed distribution data"
                description="Distribution chart populates once facility operators complete processing records."
              />
            ) : (
              <div className="h-[280px] w-full flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <RechartsPieChart>
                    <Pie
                      data={distributionData}
                      dataKey="weightKg"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={90}
                      innerRadius={45}
                      paddingAngle={4}
                      label={({name, percent}) => `${name} (${(percent * 100).toFixed(0)}%)`}
                    >
                      {distributionData.map((_, index) => (
                        <Cell key={`cell-${index}`} fill={DISTRIBUTION_COLORS[index % DISTRIBUTION_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val) => [formatExactKg(Number(val)), 'Weight']}
                      contentStyle={{
                        backgroundColor: '#101D24',
                        border: '1px solid #233640',
                        borderRadius: '8px',
                        color: '#EAF0F0',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{fontSize: '12px'}} />
                  </RechartsPieChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          {/* Waste Category Breakdown Chart */}
          <Card>
            <CardHeader
              title="Waste Category Breakdown"
              subtitle="Estimated waste volume by category (kg)"
            />
            {categoryChartData.length === 0 ? (
              <EmptyState
                icon={<BarChart3 className="h-5 w-5" />}
                title="No category breakdown data"
                description="Category chart populates from active citizen waste reports."
              />
            ) : (
              <div className="h-[280px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryChartData} margin={{top: 8, right: 12, left: 0, bottom: 24}}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5EEED" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{fill: '#68777D', fontSize: 11}}
                      axisLine={{stroke: '#DDE6E5'}}
                      tickLine={false}
                      interval={0}
                      angle={-15}
                      textAnchor="end"
                    />
                    <YAxis tick={{fill: '#68777D', fontSize: 12}} axisLine={false} tickLine={false} />
                    <Tooltip
                      formatter={(v) => [formatExactKg(Number(v)), 'Estimated Weight']}
                      contentStyle={{
                        backgroundColor: '#101D24',
                        border: '1px solid #233640',
                        borderRadius: '8px',
                        color: '#EAF0F0',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="weightKg" fill="#0E6B66" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* District-wise Summary Table */}
      <Card padding="none">
        <div className="px-5 pt-5 pb-3">
          <CardHeader
            title="District-wise Report Summary"
            subtitle="Aggregated report counts and estimated volumes across Karachi districts"
            className="mb-0"
          />
        </div>
        <DataTable
          caption="District-wise breakdown of reports and estimates"
          columns={[
            {
              key: 'district',
              header: 'Karachi District',
              render: (row) => <span className="font-medium text-[#17242B]">District {row.district}</span>,
            },
            {
              key: 'reportCount',
              header: 'Total Reports',
              align: 'right',
              render: (row) => <span className="font-mono font-semibold text-[#101D24]">{row.reportCount}</span>,
            },
            {
              key: 'estimatedKg',
              header: 'Estimated Volume',
              align: 'right',
              render: (row) => (
                <span className="font-mono font-medium text-[#0E6B66]">{formatExactKg(row.estimatedKg)}</span>
              ),
            },
          ]}
          rows={analytics.districtSummary}
          emptyState={
            <EmptyState
              icon={<MapPin className="h-5 w-5" />}
              title="No district summary data"
              description="District summaries appear when reports are logged across Karachi districts."
            />
          }
        />
      </Card>

      {/* Monthly Collection and Processing Trend */}
      {analytics.monthlyTrend.length > 0 && (
        <Card>
          <CardHeader
            title="Monthly Collection &amp; Processing Trend"
            subtitle="Comparison of collected vs processed tonnages over time"
          />
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.monthlyTrend} margin={{top: 8, right: 12, left: 0, bottom: 8}}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5EEED" vertical={false} />
                <XAxis dataKey="label" tick={{fill: '#68777D', fontSize: 11}} axisLine={{stroke: '#DDE6E5'}} tickLine={false} />
                <YAxis tick={{fill: '#68777D', fontSize: 12}} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(v, name) => [
                    formatExactKg(Number(v)),
                    name === 'collectedKg' ? 'Collected Weight' : 'Processed Weight',
                  ]}
                  contentStyle={{
                    backgroundColor: '#101D24',
                    border: '1px solid #233640',
                    borderRadius: '8px',
                    color: '#EAF0F0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{fontSize: '12px'}} />
                <Bar dataKey="collectedKg" name="Collected Weight" fill="#39D5CB" radius={[4, 4, 0, 0]} />
                <Bar dataKey="processedKg" name="Processed Weight" fill="#285B0A" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}
    </div>
  );
}
