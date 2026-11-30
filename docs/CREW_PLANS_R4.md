# R4 crew plans, framing support and order review

## Drawing organization

The default plan set follows S&S's requested installation views. It does not
print the complete engineering registers by default. Stairs and railing are
included when the configured project contains them.
An unusually large number of distinct stair flights or concrete specifications
uses clearly numbered continuations of that view so that dimensions remain
readable. Repeated footing/pad specifications are grouped by actual size,
independently of rotation.

| View | Installation information |
| --- | --- |
| Overview | Coordinated deck, stairs, railing and configured project context |
| Deck board layout | Actual installed courses, border/breaker boards, cuts and dimensions |
| Framing layout | Staggered rim plies, joists, beams and flat border/breaker supports |
| Side elevation | Finished surface, framing, beam, post and footing elevations |
| Footing specifications | Configured footing and stair-landing dimensions and concrete basis |
| Stair layout | Actual tread courses, risers, stringers and connection locations |
| Railing layout | Configured runs, posts and component/connection references |

Hardware symbols and short keys belong on the relevant views. Detailed part,
connection and enclosure registers remain available through the detailed set;
the complete parts/connections CSV remains separate. Repeated assemblies can
share a readable key without removing the original source IDs from the model.

Both modes use the same source geometry, dimension engine and vector export.
PDF paper remains ANSI B, 17 x 11 inches. Print at 100% and verify the scale
bar. DXF model geometry uses inches at 1:1; the named paper layouts retain
their physical scales. Selecting one sheet changes export scope, not the
geometry or scale. A drawing-group coordinate in DXF is not a replacement for
the original assembly coordinates retained in the CSV.

## Physical framing changes

Double-band corners are assembled one perimeter ply at a time. The inner
and outer seams therefore stagger by the actual 1.5-inch ply thickness at a
square corner. These are full-height staggered ends, not invented half-depth
notches. The same cut polygons determine the 3D members, drawing outlines and
stock requirements, including reversed outlines and nonrectangular decks.

The rotated-deck audit also corrected a clipped triangular deck-board face
that had been misclassified as a rectangle. Its real cut outline is retained;
the required stock blank and ordinary board counts do not change. Joist/beam
connection anchors now use actual individual-ply intersections and reference
only the plies touched at that location, retaining one tie allowance for the
joist/beam assembly.

Flat support is a real installed member below the picture frame or breaker.
Where a border runs along a joist, the support occupies the required clear
framing bay; it is not a narrow, unsupported sliver added just to the image.
For example, a bay from the inside of a 3-inch double rim to the near face of
a joist centered 12 inches from the outside edge is 8.25 inches wide. The
corresponding wide-face board is ripped from 2x10 stock. Different borders,
joist positions and breaker arrangements resolve from their actual geometry.

Lowered carrier blocks support the flat boards at ends, stock joints and
intermediate stations. Their tops meet the flat-board undersides, 1.5 inches
below framing top. Carrier depth fits the selected framing cavity: a 2x6
carrier below a 1.5-inch flat board fits within a 2x8 joist depth; a shallower
2x6 cavity needs a 2x4 carrier. The planner must not extend a carrier into a
beam to make a visual fit. Installed carrier cuts and support screw allowances
are included in the takeoff and keyed to the physical assembly.

The manufacturer's picture-framing guidance establishes the need for border
and field-end bearing, flush top faces, and lowered supports under flat corner
blocking. S&S's continuous-bay arrangement is an application-specific modeled
detail. The guide does not certify this complete arrangement, its span or a
particular connection capacity. Exterior-grade screw quantities are identified
as allowances; an approved connection detail still governs the selected screw,
edge distances and installation. No unverified factory drilling pattern is
drawn.

Reference: TimberTech, *Picture Framing Installation for Decking*, particularly
the single, double and triple border blocking diagrams:
https://assets.timbertech.com/content/dam/wp-content/TimberTech-DIY-Resources-Chapter-5-Picture-Framing-Installation-for-decking.pdf
and https://www.timbertech.com/resources/deck-building/how-to-picture-frame-a-deck/ .

## Research-backed interface choices

The crew views and export scope are visible. Specialized registers and preview
options are secondary controls. This applies progressive disclosure while
preserving access to the existing detailed capabilities. Visible sheet
navigation, previous/next controls and keyboard focus support moving through
the plans without remembering a hidden sheet list.

The material review offers search and category/adjustment filters, aligned
numeric columns, semantic table headings and local save feedback. An adjusted
order quantity remains distinguishable from the calculated quantity. Filters
change the review only; whole-order exports say so explicitly. Existing saved
row identities, grouping, exclusions, custom items, cut assignments and order
overrides are preserved. Order changes do not redraw installed geometry.

Primary guidance used for these decisions:

- Nielsen Norman Group, progressive disclosure:
  https://www.nngroup.com/articles/progressive-disclosure/
- Nielsen Norman Group, complex application design:
  https://www.nngroup.com/articles/complex-application-design/
- GOV.UK Design System, semantic tables and numeric alignment:
  https://design-system.service.gov.uk/components/table/
- W3C, status messages without unnecessary focus changes:
  https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html
- W3C, visible keyboard focus:
  https://www.w3.org/WAI/WCAG22/Understanding/focus-visible

These are scoped usability improvements, not a claim that the entire existing
application has received a WCAG conformance audit.

## Accuracy and verification boundaries

See `CAD_ENGINEERING_R3.md` for inherited units, material dimensions, source
provenance and exchange architecture. R4 retains the existing S&S footing and
stair-pad defaults; these are editable company estimating defaults, not a
statement that every Tennessee site has the same required foundation design.

The release verification report records the completed checks and exact source
digest. Independent OpenCascade checks now include carrier solids, vertical
clearance, positive-volume carrier clashes and actual support/end-attachment
anchors. Native DXF and PDF are read back independently. Physical model tests
compare actual Three.js members and purchasing cuts. Component/state tests
exercise the changed controls and export boundaries. A missing browser runtime
must be reported explicitly rather than described as a successful browser test.

Replicad/OpenCascade.js remains a candidate for an isolated exact-part browser
worker. CadQuery/OpenCascade and ezdxf are independent offline validators.
This release adds no browser CAD kernel, application STEP exporter, structural
certification or supplier-approved manufactured-part drawings.
