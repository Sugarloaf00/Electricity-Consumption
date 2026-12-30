# Electricity Overview

A fast, offline-first prepaid electricity purchase and meter-usage dashboard built for **`R` (ZAR)** and **`kWh`**. Log what you pay and the units you receive, record periodic meter readings to measure electricity consumed between readings, customize chart color accents, and export custom date-range CSV or print/PDF reports—all saved directly in your browser with zero accounts or external servers required.

---

## Frameworks & Tech Stack

| Layer | Technology | Purpose |
| --- | --- | --- |
| **UI Framework** | **React 19** + **TypeScript** | Modular, strongly-typed component architecture with `React.memo`, `React.lazy`, and `useMemo` |
| **Build Tool & Bundler** | **Vite 8** | Fast dev server, ES2020 production bundles, CSS code-splitting, and cacheable vendor chunks |
| **Styling System** | **Tailwind CSS v4** | Utility-first responsive layout, crisp light theme, safe-area support, and custom cubic-bezier motion |
| **Data Visualization** | **Recharts 3** | Responsive SVG charts with one unit per y-axis (Stepped Area, Grouped Bar, Runway Forecast, Unit Price Line) |
| **Icons** | **Phosphor Icons (`@phosphor-icons/react`)** | Lightweight vector iconography |
| **Persistence** | **Browser `localStorage`** | Private, zero-latency client-side storage for logs (`kragverbruik_entries_v1`) and chart accent preferences |
| **Testing** | **Node.js Built-in Test Runner (`node:test`)** via `tsx` | Deterministic unit tests for meter reconciliation, reading-interval usage math, chart themes, and CSV export |
| **Hosting / CI-CD** | **GitHub Actions + GitHub Pages** | Automated test, type-check, Vite build, and static deployment on every push to `main` |

---

## Architecture Diagram

```mermaid
flowchart TB
    User([User on Mobile or Desktop Browser]) --> UI

    subgraph UI[React 19 + Tailwind CSS v4 Interface]
        Header[HeaderNav\nOverview · History · Reports · Settings]
        Step1[Step 1: EntryFormPanel\nBuy Units & Meter Reading]
        Step2[Step 2: TrendChartCard\nKey Totals & Usage Chart kWh / R]
        Step3[Step 3: ChartsPanel\nRunway Forecast · Monthly Paid vs Used · Unit Price]
        Step4[Step 4: SummaryTableCard\nDaily/Weekly/Monthly Summary & Inline Edit/Delete]
        Settings[SettingsModal\nChart Color Presets & Custom Accents]
        History[Lazy Tab: HistoryView\nSearch · Edit · Delete]
        Reports[Lazy Tab: ReportsView\nAll Time · Select Months · Custom Dates · CSV/PDF]
    end

    subgraph Engine[Pure TypeScript Calculation Engine]
        Reconcile[src/utils/electricity.ts\nChronological meter balance, aggregation & CSV]
        Usage[src/utils/usageAnalytics.ts\nReading-to-reading usage, run-out forecast & unit pricing]
        Theme[src/utils/chartTheme.ts\nAccent presets, hex validation & contrast-safe text]
    end

    subgraph Storage[Client Storage — src/services/storage.ts]
        LS[(Browser localStorage\nEntries & Chart Accent Preferences)]
    end

    Step1 -->|Save Purchase / Reading| LS
    Step4 -->|Edit / Delete| LS
    History -->|Edit / Delete| LS
    Settings -->|Save Accent Palette| LS
    LS --> Reconcile
    LS --> Usage
    LS --> Theme
    Usage --> Step2
    Usage --> Step3
    Reconcile --> Step4
    Reconcile --> History
    Usage --> Reports
    Theme --> Step2
    Theme --> Step3
    Theme --> Reports
```

---

## Prepaid Meter Reconciliation Flow

Buying electricity units **adds** onto your remaining prepaid meter balance, while logging a **Meter Reading** calculates exact `kWh` consumed since the previous reading—spreading multi-day spans evenly as daily estimates and valuing usage strictly from your own logged purchases.

```mermaid
sequenceDiagram
    actor User
    participant Form as Step 1 Form
    participant Engine as usageAnalytics & electricity
    participant Charts as KPIs & ChartsPanel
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
    Engine-->>Charts: Daily Usage Estimate & Projected Run-Out Date updated

    User->>Form: Customize Chart Accents in Settings
    Form->>Store: Save kragverbruik_chart_accents_v1
    Engine-->>Charts: All Overview & Reports charts update live
```

---

## Key Features & Optimizations

- **Four Question-Driven Charts (One Unit per Y-Axis)**: Estimated daily/weekly/monthly usage (`kWh` or `R`), units left & projected run-out date (`kWh`), monthly paid vs estimated value used (`R`), and cost per kWh by purchase (`R/kWh`).
- **Customizable Chart Accents**: Built-in presets (including a high-contrast colorblind-friendly palette) plus individual custom color pickers with automatic readable text contrast.
- **Lazy-Loaded Secondary Views**: `HistoryView` and `ReportsView` load on demand via `React.lazy` + `Suspense`, keeping initial Overview load fast.
- **Memoized Rendering**: Heavy visualization components (`TrendChartCard`, `ChartsPanel`, `SummaryTableCard`, `HeaderNav`) are wrapped in `React.memo` with `useCallback` handlers so typing in the entry form never re-renders SVG charts.
- **Cache-Friendly Chunk Splitting**: Vite splits `vendor-react`, `vendor-charts`, and `vendor-icons` into separate hashed bundles so repeat visits reuse cached libraries.
- **Responsive Mobile & Desktop Fit**: Safe-area insets (`viewport-fit=cover`), `overflow-x: clip`, non-zooming 16px mobile inputs, and readable charts verified down to 390px screens.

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

### How to Enable GitHub Pages
1. Push this project to your GitHub repository.
2. Open your repository on GitHub and go to **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. The included `.github/workflows/deploy-pages.yml` workflow will automatically test, type-check, build, and publish your site at `https://<your-username>.github.io/<your-repo-name>/`.

---

## Local Development & Testing

```bash
# Install dependencies
npm install

# Run local dev server (http://localhost:3000)
npm run dev

# Run pure logic unit tests
npx tsx --test src/utils/electricity.test.ts src/utils/usageAnalytics.test.ts src/utils/chartTheme.test.ts

# Type-check and build production bundle
npm run lint
npm run build
```
