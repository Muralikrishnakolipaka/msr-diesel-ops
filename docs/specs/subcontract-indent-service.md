# Subcontract, indents and service records

Migration 0014 is additive. It keeps the original payment, invoice, report and asset history. Old payments have a null subcontract (shown as — and filterable as Not set); new submissions require one of MSR, SMR, Balaji or Rockteck. Invoice removal detaches the current version only, retaining immutable previous versions and approval history.

Indent items are a request plus optional purchase confirmation. Purchase confirmation is for the full requested quantity; partial fulfilment is not introduced. Request supplier and actual purchase supplier are retained separately. Only confirmed purchases appear in the previous-purchase suggestions. Item descriptions are normalized for matching; exact same site/date/item/UOM/quantity/supplier requests are rejected. New records retain user and site attribution and are audited.

Service records reference the assigned asset and site at the selected date. A service event stores registration, type and name snapshots, the reading and selected Hours/KM unit, and validated invoice bytes with an SHA-256 checksum. The existing secure individual-invoice upload endpoint handles service uploads too, with independent service permissions. Both payment and service files are included in the normal whole-database backup. No proxy changes are required.

Default access: Administrator all new permissions; Site manager create/view/export both modules for assigned sites; Office checker confirm purchases and view/export both; Viewer view/export. Directors and Payment users keep existing payment permissions. Custom roles can be granted the new permissions. No new cross-site access is granted.

Before production deploy: wait for both GitHub CI jobs, take and verify a full MySQL backup (including MEDIUMBLOBs), build setup/web/worker, run setup (migrations and grants), then recreate only web and worker. Smoke test mobile and desktop: upload/gallery/camera, a new subcontract payment and filter/export, purchase confirmation and subsequent repeat item, assigned machine/service history and invoice, and denied cross-site access. Verify older payment history, DPR and analytics.
