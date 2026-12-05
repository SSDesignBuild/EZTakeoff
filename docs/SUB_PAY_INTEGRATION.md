# Private subcontractor pay — implementation contract

## Source and boundary

The owner-provided `Sub Paysheet - Sub Pay Price Sheet.pdf` is the source of
truth for the schedule. Its screen-framing, motorized-unit,
electrical, custom-extra, patio-cover, sunroom, decking and outdoor-living
rows are transcribed into `src/lib/subPay.ts` as `SUB_PAY_RATES` with
`SUB_PAY_SCHEDULE_REVISION = 3`. The original seed is in
`supabase/migrations/20261204090000_sub_pay_private.sql`.
Owner updates are applied by `20261204100000_sub_pay_schedule_revision2.sql`:
3-inch insulated cover is $8, Picture Frame is $5, Add Drink Rail is $10,
Aluminum Railing is $25, Wrap Post and beams is $5, and Privacy Wall uses
the `Sqft length x height` unit. `20261204110000_sub_pay_schedule_revision3.sql`
adds the owner-provided rates: Fresco is $10/sqft, Aria is $8/sqft, Solé is
$12/sqft, measured screen/enclosure labor uses the Renaissance Screen Framing
rate of $20/PLF, and concrete at or below 400 sqft is $10/sqft. The separate
Motorized Units rows remain reserved for a future motorized-shade design scope;
Solé is not treated as a motorized-unit bracket.

This is internal compensation data. It must not be placed in
`design_json`, `quote_designs`, client-review snapshots, presentation payloads
or public storage. The staff library is the only current UI entry point.

## What EZTakeoff does now

When an authenticated EZTakeoff staff member opens a saved design in the
staff library, the **Subcontractor pay** panel:

1. Reuses the current estimator handoff geometry, selections, fixtures and
   material rows.
2. Applies the versioned schedule to supported deck, cover, stair, electrical,
   screen, sunroom, site-concrete and outdoor-living scope.
3. Shows an itemized quantity, unit, rate, pay and source for every matched
   line, plus the total expected install/labor pay.
4. Lists unmapped scope and assumptions instead of silently guessing a rate.
   It separately lists detected design items that need an owner-provided rate
   under **Needs owner pricing**.
5. Downloads a `sns.eztakeoff.sub-pay-v1` handoff for the Estimator team.
6. Can save an immutable staff-only snapshot after the private database
   migration has been applied.

The master-admin account opens **Workspace settings → Subcontractor pay
schedule**. `Sergio@snsdesignbuild.com` can edit category, item, unit and rate,
add rows, and deactivate rows. Saving appends a new full schedule revision;
inactive rows remain in history and are not used for new calculations. New
rows also participate in conservative label matching when a generated design
material contains the exact item phrase.

The panel is rendered inside the authenticated `StaffLibrary` branch. It is
not rendered in client review or public cloud design components. The snapshot
RPC rechecks the staff role, project access, current design revision, schedule
revision, rate keys, line totals and aggregate total server-side.

## Private database objects

The dedicated EZTakeoff Supabase project receives:

- `ez_private.sub_pay_rates`: versioned rate rows; RLS enabled and no client
  table grants.
- `ez_private.sub_pay_admins` and `ez_private.pending_sub_pay_admins`: the
  master-admin binding for `Sergio@snsdesignbuild.com`; only this account may
  publish a new schedule revision.
- `ez_private.sub_pay_snapshots`: immutable `(design_id, design_revision)`
  snapshots; RLS enabled and no client table grants.
- `public.ez_sub_pay_schedule()`: staff-only read of the current active
  schedule.
- `public.ez_save_sub_pay_schedule(...)`: master-admin-only append of a new
  full schedule revision. Deactivation is used instead of destructive delete
  so saved job snapshots retain their original meaning.
- `public.ez_save_sub_pay_snapshot(...)`: a narrow authenticated wrapper around
  the staff-checked private function. It is not a public or anonymous endpoint.

Apply the migration only to the dedicated EZTakeoff database, after confirming
the existing `ez_private` staff/project migrations are present. Do not apply
it to the Estimator project under a different schema.

## Estimator handoff and remaining integration

The downloaded payload is intentionally stable and contains:

- project ID and exact design revision;
- schedule revision, currency, itemized lines, total, assumptions and unmapped
  warnings;
- customer name/address for internal job matching;
- an Estimator reference placeholder (`quoteId` and `externalEstimateId`);
- `visibility: "staff-and-assigned-subcontractor-only"`.

The current Windows checkout of S&S Estimator is an older clean checkpoint and
the Mac mini has uncommitted work that is not visible from this workspace. For
that reason this pass does **not** write into Estimator tables or replace its
source. Once the Mac mini publishes the current source/checkpoint, the next
integration must add, in that source:

1. A private `sub_pay_snapshots` record keyed by quote/job, EZTakeoff project
   ID, design revision and schedule revision.
2. An idempotent authenticated handoff endpoint or RPC that accepts only a
   staff-created `sns.eztakeoff.sub-pay-v1` payload and verifies its totals.
3. A sold-quote/job-assignment action that copies the immutable snapshot to the
   assigned job; changing a later schedule revision must not rewrite a sold
   job's expected pay.
4. Staff-only breakdown access. If assigned subcontractors should see their
   own expected pay, implement a separate least-privilege sub role and expose
   only the assigned job's snapshot—not the company-wide schedule or other
   subcontractors' pay.

No native iOS/Xcode/App Store source was changed in this pass. The eventual
Estimator app-store build must be made from the Mac mini's current Xcode
source; server-side handoff/storage changes can ship independently only after
the Mac source confirms its API contract.

## Owner decisions still required

- Confirm whether an assigned subcontractor may see their expected pay in the
  Estimator app, or whether it remains staff-only.
- Confirm the Mac mini's current commit/working-tree checkpoint before the
  Estimator migration is authored.
- Apply the dedicated EZTakeoff migration, then verify the private snapshot
  button in a Git-built preview with a staff account.
