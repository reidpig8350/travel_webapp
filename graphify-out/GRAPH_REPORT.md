# Graph Report - euro_trip  (2026-12-11)

## Corpus Check
- 60 files · ~25,012 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 3, .example 1, .ico 1)

## Summary
- 358 nodes · 813 edges · 14 communities (12 shown, 2 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 6 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `bd4f10a2`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app/page.tsx
- next
- sheets.ts
- package.json
- FirestoreRepository
- maps.ts
- compilerOptions
- ShoppingModal.tsx
- repositories/index.ts
- ItinerarySection
- layout.tsx
- Euro Trip
- AGENTS.md
- deploy-cloudrun.sh

## God Nodes (most connected - your core abstractions)
1. `next` - 26 edges
2. `GoogleSheetsRepository` - 21 edges
3. `ExpenseItem` - 19 edges
4. `Home()` - 18 edges
5. `ItineraryItem` - 17 edges
6. `FirestoreRepository` - 17 edges
7. `requireDbUser()` - 17 edges
8. `repositories()` - 16 edges
9. `compilerOptions` - 16 edges
10. `lucide-react` - 15 edges

## Surprising Connections (you probably didn't know these)
- `fixture()` --calls--> `GoogleSheetsRepository`  [EXTRACTED]
  tests/sheets.test.ts → src/lib/repositories/sheets.ts
- `ShoppingModalProps` --references--> `ExchangeRates`  [EXTRACTED]
  src/components/ShoppingModal.tsx → src/types/index.ts
- `EditItineraryModalProps` --references--> `ItineraryItem`  [EXTRACTED]
  src/components/EditItineraryModal.tsx → src/types/index.ts
- `GoogleSheetsRepository` --implements--> `ItineraryRepository`  [EXTRACTED]
  src/lib/repositories/sheets.ts → src/lib/repositories/types.ts
- `GoogleSheetsRepository` --implements--> `ExpenseRepository`  [EXTRACTED]
  src/lib/repositories/sheets.ts → src/lib/repositories/types.ts

## Import Cycles
- None detected.

## Communities (14 total, 2 thin omitted)

### Community 0 - "app/page.tsx"
Cohesion: 0.05
Nodes (37): lucide-react, react, LoginContent(), LoginPage(), Home(), InteractiveMap, AddItineraryModal(), AddItineraryModalProps (+29 more)

### Community 1 - "next"
Cohesion: 0.07
Nodes (39): nextConfig, googleapis, next, GET(), getRedirectUri(), GET(), GET(), GET() (+31 more)

### Community 2 - "sheets.ts"
Cohesion: 0.12
Nodes (32): @google-cloud/firestore, GET(), POST(), POST(), PATCH(), GET(), POST(), firestore (+24 more)

### Community 3 - "package.json"
Cohesion: 0.06
Nodes (45): eslintConfig, dependencies, @google-cloud/firestore@^9.4.1, googleapis@^186.0.0, @hello-pangea/dnd@^18.0.1, leaflet@^1.9.4, lucide-react@^1.59.0, next@^16.4.6 (+37 more)

### Community 4 - "FirestoreRepository"
Cohesion: 0.16
Nodes (7): FirestoreRepository, toExpense(), toItinerary(), ExpenseRepository, ItineraryRepository, NewExpense, NewItinerary

### Community 5 - "maps.ts"
Cohesion: 0.25
Nodes (15): GET(), POST(), extractGoogleMapsUrl(), extractSpotNamePrefix(), geoCache, geocodeQueryGoogle(), geocodeQueryNominatim(), parseCoordinatesAndSpotName() (+7 more)

### Community 6 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 7 - "ShoppingModal.tsx"
Cohesion: 0.14
Nodes (10): DEFAULT_QUICK_PHRASES, DEFAULT_SOURCE_LANGS, DEFAULT_TARGET_LANGS, evaluateMath(), LanguageOption, parseLanguages(), parseQuickPhrases(), ShoppingModal() (+2 more)

### Community 8 - "repositories/index.ts"
Cohesion: 0.33
Nodes (10): GET(), POST(), POST(), DELETE(), failure(), GET(), POST(), PUT() (+2 more)

### Community 9 - "ItinerarySection"
Cohesion: 0.39
Nodes (7): getCategoryBadge(), ItinerarySection(), cancelLongPress(), handleDragEnd(), handlePointerDown(), handlePointerMove(), handlePointerUp()

### Community 10 - "layout.tsx"
Cohesion: 0.29
Nodes (4): geistMono, geistSans, metadata, viewport

### Community 11 - "Euro Trip"
Cohesion: 0.40
Nodes (4): Cloud Run / Cloud Firestore, Euro Trip, 本地啟動, 資料與權限

## Knowledge Gaps
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `next` to `app/page.tsx`, `sheets.ts`, `package.json`, `maps.ts`, `repositories/index.ts`, `layout.tsx`?**
  _High betweenness centrality (0.338) - this node is a cross-community bridge._
- **Should `app/page.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.05297334244702666 - nodes in this community are weakly interconnected._
- **Why does `ItineraryItem` connect `app/page.tsx` to `sheets.ts`, `FirestoreRepository`?**
  _High betweenness centrality (0.055) - this node is a cross-community bridge._
- **Should `next` be split into smaller, more focused modules?**
  _Cohesion score 0.06504494976203067 - nodes in this community are weakly interconnected._
- **Why does `ExpenseItem` connect `app/page.tsx` to `sheets.ts`, `FirestoreRepository`?**
  _High betweenness centrality (0.054) - this node is a cross-community bridge._
- **Should `sheets.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.11809923130677848 - nodes in this community are weakly interconnected._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.056429232192414434 - nodes in this community are weakly interconnected._