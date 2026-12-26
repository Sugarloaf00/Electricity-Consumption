# Electricity Overview

A fast, offline-first prepaid electricity purchase and meter-usage dashboard built for **South African Rand (`R` / ZAR)**. Log what you pay and the `kWh` you receive, record periodic meter readings to calculate exact electricity consumed, explore animated multi-chart insights, and export custom date-range CSV or print/PDF reports—all saved directly in your browser with zero accounts or external servers required.

---

## Frameworks & Tech Stack

| Layer | Technology | Purpose |
| --- | --- | --- |
| **UI Framework** | **React 19** + **TypeScript** | Modular, strongly-typed component architecture with `React.memo`, `React.lazy`, and `useMemo` |
| **Build Tool & Bundler** | **Vite 8** | Fast dev server, ES2020 production bundles, CSS code-splitting, and cacheable vendor chunks |
| **Styling System** | **Tailwind CSS v4** | Utility-first responsive layout, crisp light theme, safe-area support, and custom cubic-bezier motion |
| **Data Visualization** | **Recharts 3** | Responsive SVG charts (Composed Bar/Line, Donut Pie, Area, Grouped Bar, Trend Line) with smooth animations |
| **Icons** | **Phosphor Icons (`@phosphor-icons/react`)** | Lightweight vector iconography |
| **Persistence** | **Browser `localStorage`** | Private, zero-latency client-side storage for electricity purchases and meter readings |
| **Testing** | **Node.js Built-in Test Runner (`node:test`)** via `tsx` | Fast deterministic unit tests for prepaid meter math, aggregation, report filters, and CSV export |
| **Hosting / CI-CD** | **GitHub Actions + GitHub Pages** | Automated test, type-check, Vite build, and static deployment on every push to `main` |

---

## Architecture Diagram

```mermaid
flowchart TB
    User([User on Mobile or Desktop Browser]) --> UI

    subgraph UI[React 19 + Tailwind CSS v4 Interface]
        Header[HeaderNav\nOverview · History · Reports]
        Step1[Step 1: EntryFormPanel\nBuy Units & Meter Reading]
        Step2[Step 2: TrendChartCard\nAnimated KPIs & Composed Chart]
        Step3[Step 3: ChartsCarouselRow\nPie · Meter Balance · Bought vs Used · Cumulative · Rate]
        Step4[Step 4: SummaryTableCard\nDaily/Weekly/Monthly Summary & Inline Edit/Delete]
        History[Lazy Tab: HistoryView\nSearch · Edit · Delete]
        Reports[Lazy Tab: ReportsView\nAll Time · Select Months · Custom Dates · CSV/PDF]
    end

    subgraph Engine[Pure TypeScript Calculation Engine — src/utils/electricity.ts]
        Reconcile[reconcileMeterTimeline\nSingle-pass chronological meter math]
        Aggregate[aggregateEntries\nDaily / Weekly / Monthly buckets]
        Metrics[computeOverviewMetrics\nBalance · Spend · Usage · Days Left]
        Filter[filterEntriesByReportRange & buildCsvReport\nMulti-month & Custom Date CSV Generator]
    end

    subgraph Storage[Client Storage — src/services/storage.ts]
        LS[(Browser localStorage\nSilent offline persistence)]
    end

    Step1 -->|Save Purchase / Reading| LS
    Step4 -->|Edit / Delete| LS
    History -->|Edit / Delete| LS
    LS -->|Entries Array| Reconcile
    Reconcile --> Aggregate
    Reconcile --> Metrics
    Aggregate --> Step2
    Aggregate --> Step3
    Aggregate --> Step4
    Metrics --> Step1
    Metrics --> Step2
    Reconcile --> History
    Filter --> Reports
```

---

## Prepaid Meter Reconciliation Flow

Buying electricity units **adds** onto your remaining prepaid meter balance, while logging a **Meter Reading** calculates exact `kWh` consumed since the previous balance—even if you add, edit, or delete historical entries out of order.

```mermaid
sequenceDiagram
    actor User
    participant Form as Step 1 Form
    participant Engine as reconcileMeterTimeline()
    participant Charts as KPIs & Recharts Views
    participant Store as Browser localStorage

    User->>Form: Log Starting Meter Reading (20.0 kWh)
    Form->>Store: Save reading entry
    Engine-->>Charts: Meter Balance = 20.0 kWh

    User->>Form: Log Purchase (R150.00 / +32.0 kWh)
    Form->>Store: Save purchase entry
    Engine->>Engine: 20.0 + 32.0 = 52.0 kWh (R4.69/kWh)
    Engine-->>Charts: Meter Balance = 52.0 kWh · Spend = R150.00

    User->>Form: Log Meter Reading (34.0 kWh)
    Form->>Store: Save reading entry
    Engine->>Engine: Used = 52.0 - 34.0 = 18.0 kWh
    Engine-->>Charts: Actual Usage = 18.0 kWh · Est. Days Left updated

    User->>Form: Log Next Purchase (R200.00 / +43.0 kWh)
    Form->>Store: Save purchase entry
    Engine->>Engine: 34.0 + 43.0 = 77.0 kWh
    Engine-->>Charts: Meter Balance = 77.0 kWh · All 5 charts animate smoothly
```

---

## Performance & Efficiency Optimizations

- **Single-Pass Timeline Reconciliation**: `reconcileMeterTimeline()` runs once per state change and is shared across KPIs, daily/weekly/monthly aggregations, meter balance series, and summary tables—eliminating redundant sorting and loops.
- **Lazy-Loaded Secondary Views**: `HistoryView` and `ReportsView` load on demand via `React.lazy` + `Suspense`, keeping initial Overview load fast.
- **Memoized Rendering**: Heavy visualization components (`TrendChartCard`, `ChartsCarouselRow`, `SummaryTableCard`, `HeaderNav`) are wrapped in `React.memo` with `useCallback` handlers so typing in the entry form never re-renders SVG charts.
- **Cache-Friendly Chunk Splitting**: Vite splits `vendor-react`, `vendor-charts`, and `vendor-icons` into separate hashed bundles so repeat visits reuse cached libraries.
- **Universal Mobile & Cross-Browser Fit**: Safe-area insets (`viewport-fit=cover`), `overflow-x: clip`, non-zooming 16px mobile inputs, touch-momentum chart swiping, and responsive layouts verified down to 320px screens.

---

## GitHub Pages CI/CD Pipeline

```mermaid
flowchart LR
    Push[Push to main branch] --> Checkout[Checkout Code]
    Checkout --> Install[Install Dependencies]
    Install --> Test[Run node:test Unit Tests]
    Test --> Lint[TypeScript Check tsc --noEmit]
    Lint --> Build[Vite Build ./dist with relative base]
    Build --> Upload[Upload Pages Artifact]
    Upload --> Deploy[Live on GitHub Pages]
```

### How to Enable GitHub Pages After Pushing
1. Push this project to your GitHub repository (using the **GitHub** button in AI Studio).
2. Open your repository on GitHub and go to **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. The included `.github/workflows/deploy-pages.yml` workflow will automatically test, build, and publish your live site at `https://<your-username>.github.io/<your-repo-name>/`.

---

## Local Development & Testing

```bash
# Install dependencies
npm install

# Run local dev server (http://localhost:3000)
npm run dev

# Run pure logic unit tests
npx tsx --test src/utils/electricity.test.ts

# Type-check and build production bundle
npm run lint
npm run build
```
