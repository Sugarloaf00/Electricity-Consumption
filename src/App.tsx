import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { CurrencyCode, ElectricityEntry, Granularity } from './types/energy';
import {
  aggregateEntries,
  buildCsvReport,
  computeOverviewMetrics,
  formatHumanDate,
  formatKwh,
  formatMoney,
  getEntryType,
  getTodayIsoDate,
  reconcileMeterTimeline,
} from './utils/electricity';
import {
  buildBalanceRunwayForecast,
  calculateReadingUsage,
} from './utils/usageAnalytics';
import {
  loadChartAccents,
  loadEntries,
  saveChartAccents,
  saveEntries,
  triggerFileDownload,
} from './services/storage';
import { ChartAccents, DEFAULT_CHART_ACCENTS } from './utils/chartTheme';
import { BezelCard } from './components/BezelCard';
import { ChartsPanel } from './components/ChartsPanel';
import { ConfirmActionModal, ConfirmDialogState } from './components/ConfirmActionModal';
import {
  EntryFormPanel,
  QuickLogModal,
  SaveEntryPayload,
} from './components/EntryFormPanel';
import { ActiveTab, HeaderNav } from './components/HeaderNav';
import { SettingsModal } from './components/SettingsModal';
import { SummaryTableCard } from './components/SummaryTableCard';
import { TrendChartCard } from './components/TrendChartCard';

const HistoryView = lazy(() =>
  import('./components/HistoryView').then((mod) => ({ default: mod.HistoryView }))
);
const ReportsView = lazy(() =>
  import('./components/ReportsView').then((mod) => ({ default: mod.ReportsView }))
);

const CURRENCY: CurrencyCode = 'ZAR';

function TabLoadingFallback() {
  return (
    <div className="py-12 flex items-center justify-center">
      <div className="h-6 w-6 rounded-full border-2 border-emerald-600/25 border-t-emerald-600 animate-spin" />
    </div>
  );
}

export default function App() {
  const [entries, setEntries] = useState<ElectricityEntry[]>(() => loadEntries());
  const [chartAccents, setChartAccents] = useState<ChartAccents>(() => loadChartAccents());

  // UI state
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [granularity, setGranularity] = useState<Granularity>('daily');
  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<ElectricityEntry | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);

  useEffect(() => {
    saveEntries(entries);
  }, [entries]);

  useEffect(() => {
    saveChartAccents(chartAccents);
  }, [chartAccents]);

  useEffect(() => {
    if (!statusMessage) return;
    const timer = window.setTimeout(() => setStatusMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [statusMessage]);

  // Single chronological reconciliation + reading-based usage analytics reused across KPIs & charts
  const reconciledEntries = useMemo(() => reconcileMeterTimeline(entries), [entries]);

  const usageAnalytics = useMemo(() => calculateReadingUsage(entries), [entries]);

  const balanceForecast = useMemo(
    () => buildBalanceRunwayForecast(entries, usageAnalytics, getTodayIsoDate()),
    [entries, usageAnalytics]
  );

  const summaries = useMemo(
    () => aggregateEntries(entries, granularity, reconciledEntries),
    [entries, granularity, reconciledEntries]
  );

  const metrics = useMemo(
    () => computeOverviewMetrics(entries, getTodayIsoDate(), reconciledEntries),
    [entries, reconciledEntries]
  );

  const handleOpenQuickLog = useCallback(() => {
    setEditingEntry(null);
    setQuickLogOpen(true);
  }, []);

  const handleCloseQuickLog = useCallback(() => {
    setQuickLogOpen(false);
    setEditingEntry(null);
  }, []);

  const handleEditEntry = useCallback((entry: ElectricityEntry) => {
    setEditingEntry(entry);
    setQuickLogOpen(true);
  }, []);

  const handleOpenReports = useCallback(() => {
    setActiveTab('reports');
  }, []);

  const handleOpenSettings = useCallback(() => {
    setSettingsOpen(true);
  }, []);

  const handleResetChartAccents = useCallback(() => {
    setChartAccents({ ...DEFAULT_CHART_ACCENTS });
    setStatusMessage('Reset chart color accents to default.');
  }, []);

  const handleSaveEntry = useCallback((payload: SaveEntryPayload) => {
    const nowIso = new Date().toISOString();

    if (payload.id) {
      setEntries((prev) =>
        prev.map((e) =>
          e.id === payload.id
            ? {
                ...e,
                type: payload.type,
                date: payload.date,
                kwh: payload.kwh,
                cost: payload.cost,
                meterReading: payload.type === 'reading' ? payload.meterReading : undefined,
                updatedAt: nowIso,
              }
            : e
        )
      );
      setStatusMessage(`Updated entry for ${formatHumanDate(payload.date)}.`);
    } else {
      const newEntry: ElectricityEntry = {
        id: `entry-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: payload.type,
        date: payload.date,
        kwh: payload.kwh,
        cost: payload.cost,
        meterReading: payload.type === 'reading' ? payload.meterReading : undefined,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setEntries((prev) => [...prev, newEntry]);
      if (payload.type === 'reading') {
        setStatusMessage(
          `Saved meter reading: ${formatKwh(payload.meterReading ?? 0)} on ${formatHumanDate(payload.date)}.`
        );
      } else {
        setStatusMessage(
          `Saved purchase: ${formatMoney(newEntry.cost, CURRENCY)} · +${formatKwh(newEntry.kwh)}.`
        );
      }
    }

    setQuickLogOpen(false);
    setEditingEntry(null);
  }, []);

  const handleDeleteEntryRequest = useCallback((entry: ElectricityEntry) => {
    const humanDate = formatHumanDate(entry.date);
    const isReading = getEntryType(entry) === 'reading';
    const summaryLine = isReading
      ? `Meter reading: ${formatKwh(entry.meterReading ?? 0)}`
      : `${formatMoney(entry.cost, CURRENCY)} · ${formatKwh(entry.kwh)}`;

    setConfirmDialog({
      title: isReading ? 'Delete Meter Reading?' : 'Delete Purchase Entry?',
      description: `Remove the ${isReading ? 'meter reading' : 'purchase'} from ${humanDate} (${summaryLine})? Your meter balance and charts will update automatically.`,
      details: isReading
        ? [`Date: ${humanDate}`, `Meter Reading: ${formatKwh(entry.meterReading ?? 0)}`]
        : [
            `Date: ${humanDate}`,
            `Amount Paid: ${formatMoney(entry.cost, CURRENCY)}`,
            `Units Bought: ${formatKwh(entry.kwh)}`,
          ],
      confirmLabel: 'Delete Entry',
      variant: 'danger',
      onConfirm: () => {
        setEntries((prev) => prev.filter((e) => e.id !== entry.id));
        setConfirmDialog(null);
        setStatusMessage(`Deleted entry from ${humanDate}.`);
      },
    });
  }, []);

  const handleExportCurrentCsv = useCallback(() => {
    const csv = buildCsvReport(entries, summaries, granularity, CURRENCY);
    triggerFileDownload(
      csv,
      `electricity-${granularity}-report-${getTodayIsoDate()}.csv`,
      'text/csv;charset=utf-8'
    );
    setStatusMessage('Downloaded CSV electricity report.');
  }, [entries, summaries, granularity]);

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#F6F6F3] text-[#111315]">
      <HeaderNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenQuickLog={handleOpenQuickLog}
        onOpenSettings={handleOpenSettings}
      />

      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-8 pt-4 sm:pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-5">
        {statusMessage && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-2xl px-4 py-3 text-xs font-medium bg-emerald-600/10 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-200 ring-1 ring-emerald-600/20 flex items-center justify-between gap-4 animate-soft-reveal no-print"
          >
            <span>{statusMessage}</span>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="text-xs underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeTab === 'overview' && (
          <div className="space-y-5 animate-soft-reveal">
            <h1 className="sr-only">Electricity Overview</h1>

            {/* Step 1 (Left, 4 cols) + Step 2 (Right, 8 cols) — Equal-Height Bento */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
              <div
                id="step-1"
                className="min-w-0 xl:col-span-4 scroll-mt-20 no-print"
                data-testid="overview-form-card"
              >
                <BezelCard className="h-full" innerClassName="p-4 sm:p-6">
                  <EntryFormPanel
                    stepNumber={1}
                    title="Log Purchase or Reading"
                    compact
                    currency={CURRENCY}
                    currentMeterBalance={metrics.currentMeterBalance}
                    avgRate={metrics.avgRate}
                    onSave={handleSaveEntry}
                  />
                </BezelCard>
              </div>

              <div
                id="step-2"
                className="min-w-0 xl:col-span-8 scroll-mt-20"
                data-testid="overview-trend-card"
              >
                <TrendChartCard
                  stepNumber={2}
                  className="h-full"
                  usage={usageAnalytics}
                  forecast={balanceForecast}
                  metrics={metrics}
                  granularity={granularity}
                  onChangeGranularity={setGranularity}
                  currency={CURRENCY}
                  onOpenQuickLog={handleOpenQuickLog}
                  chartAccents={chartAccents}
                />
              </div>
            </div>

            {/* Step 3: Clean Question-Driven Insights (Runway, Monthly Paid vs Used, Purchase Unit Price) */}
            <ChartsPanel
              stepNumber={3}
              entries={entries}
              usage={usageAnalytics}
              forecast={balanceForecast}
              granularity={granularity}
              onChangeGranularity={setGranularity}
              currency={CURRENCY}
              includeUsageChart={false}
              onOpenQuickLog={handleOpenQuickLog}
              chartAccents={chartAccents}
            />

            {/* Step 4: Summary, Manage Entries (Edit/Delete), CSV & Reports */}
            <div id="step-4" className="scroll-mt-20 animate-soft-reveal animate-delay-2">
              <SummaryTableCard
                stepNumber={4}
                summaries={summaries}
                reconciledEntries={reconciledEntries}
                granularity={granularity}
                onChangeGranularity={setGranularity}
                currency={CURRENCY}
                onExportCsv={handleExportCurrentCsv}
                onEditEntry={handleEditEntry}
                onDeleteEntry={handleDeleteEntryRequest}
                onOpenReports={handleOpenReports}
              />
            </div>
          </div>
        )}

        {activeTab === 'history' && (
          <Suspense fallback={<TabLoadingFallback />}>
            <HistoryView
              entries={entries}
              currency={CURRENCY}
              onEditEntry={handleEditEntry}
              onDeleteEntry={handleDeleteEntryRequest}
              onOpenQuickLog={handleOpenQuickLog}
            />
          </Suspense>
        )}

        {activeTab === 'reports' && (
          <Suspense fallback={<TabLoadingFallback />}>
            <ReportsView
              entries={entries}
              currency={CURRENCY}
              onStatusMessage={setStatusMessage}
              chartAccents={chartAccents}
            />
          </Suspense>
        )}
      </main>

      {/* Quick Log / Edit Modal */}
      <QuickLogModal
        open={quickLogOpen}
        currency={CURRENCY}
        currentMeterBalance={metrics.currentMeterBalance}
        avgRate={metrics.avgRate}
        editingEntry={editingEntry}
        onSave={handleSaveEntry}
        onCancel={handleCloseQuickLog}
      />

      {/* Settings Modal (Chart Color Accents) */}
      <SettingsModal
        open={settingsOpen}
        accents={chartAccents}
        onChangeAccents={setChartAccents}
        onResetAccents={handleResetChartAccents}
        onClose={() => setSettingsOpen(false)}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmActionModal
        dialog={confirmDialog}
        busy={false}
        onClose={() => setConfirmDialog(null)}
      />
    </div>
  );
}
