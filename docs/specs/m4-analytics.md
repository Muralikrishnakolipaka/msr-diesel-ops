# M4: KPIs, forecasts, charts and dashboards

PRD 5.7 and 5.8.

- [x] Analytics screens: overview, stock and forecast, usage and efficiency, fleet and reporting
- [x] Figures filter by date range and site, compare with the previous period and link to the reports behind them
- [x] A figure without enough data says "Not enough data"
- [x] Days of cover, run-out date, order-by date, 7 and 30 day need with a range, month end, with the method shown and how far off it was
- [x] Unusual day and unusual machine consumption warnings
- [x] An administrator builds a chart without SQL, including on a custom field, with a live preview
- [x] Charts go on dashboards shown to chosen roles; a default dashboard ships
- [x] Every viewer sees only their own sites

Decisions
- Data for a request is read through Prisma with the actor's sites in the query, then summed in plain functions. A range is at most 366 days.
- A chart definition is data checked against an allow-list. Nothing from it reaches SQL as text.
- A dashboard with no roles chosen is shown to everyone who may see dashboards.
- Delivery lead time (2 days) and unusual threshold (30%) are fixed here; the settings screen comes with M5.
