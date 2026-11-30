# ADR-008: Immersive sessions are Commands; the scene says where the player stands

- Status: Accepted (2026-10-17).
- Evidence: `packages/effect-three-foldkit/src/dom/xr.ts`, `dom/xrHub.ts`, `dom/xrSpaces.ts`,
  `src/xr.ts`;
  `packages/effect-three/src/kernel/pointer.ts` (`pickRay`, `createSelectTracker`);
  `e2e/xr.test.ts` (a real WebXR session under Meta's IWER emulating a Quest 3).
- References: React Three Fiber `core/configuration.ts` and `core/loop.ts` at `d74622e`;
  pmndrs/xr at `0e1acd8` (`packages/xr/src/store.ts`, `init.ts`, `emulate.ts`, `space.ts`, `anchor.ts`, `plane.ts`).

## Context

`@react-three/xr` keeps a store with `enterVR()`/`enterAR()`, connects it to the renderer,
and places the player with `<XROrigin>`. React Three Fiber hands frame driving to the
session (`xr.setAnimationLoop`) while it presents. Controllers are pointers that hit-test
along their target rays and raise the usual pointer events.

Browsers start a session only from a user gesture, and a session is page-wide: one at a
time, presenting one renderer.

## Decision

- **A scene opts in with data.** `scene({ xr: xr({ origin, heading, referenceSpace,
  framebufferScale }) })`. The kernel only holds it; its renderer contract stays free of
  WebXR.
- **Entering and leaving are Commands.** The Foldkit environment's `xr.supported(mode)`,
  `xr.enter(mode)` and `xr.exit` are Effects. `enter`, run from the Command a click
  produces, requests a session with the reference space required (pmndrs/xr's
  `buildXRSessionInit`) and presents the mounted scene that describes `xr`.
- **The session drives frames.** As React Three Fiber does: `xr.enabled`, the reference
  space type and framebuffer scale before `setSession`, then `xr.setAnimationLoop` draws
  every frame the session gives while the page's frames stand aside; when it ends the page
  draws again. Offscreen passes keep their own cameras; views and post-processing give way
  to the headset's views.
- **The origin is an offset reference space.** The player stands at `origin` facing
  `heading`, as three.js's teleport example offsets the space; a new origin moves them.
- **Controllers and hands speak the pointer vocabulary.** Every frame each input source's
  target ray is an `Aim`: what it points at gets `PointerEnter` and `PointerLeave` (per
  source). A select (trigger or pinch) becomes `PointerDown`, `PointerUp` and `Click` on
  what its ray hits (`pickRay`), or `PointerMissed`; held on a mesh it captures it, and
  once the ray has turned a degree or moved a centimetre it `Drag`s it until `DragEnd`, as
  @react-three/xr's pointers do (hands never hold still, and a select that does not move
  is a click). A source put down leaves, and ends its drag. `onXRSession` reports
  sessions starting and ending, whoever ends them.
- **Sticks and buttons are discrete events; locomotion is a function.** A thumbstick
  pushed past halfway (back under a third to centre) is an `XrStick`; `xr-standard`
  buttons pressed and released are `XrButton`s. `locomote(xr, stick)` is pmndrs/xr's
  controller locomotion as a step: the right stick snap-turns 45°, the left steps a metre
  along the facing; `teleport(xr, point)` stands the player there. The Model keeps `xr`.
- **AR shows the room.** A session whose environment blend mode is not opaque leaves
  any scene background out of its frames (three already clears to transparent). With
  `xr({ hitTest: true })` it asks for hit testing (optionally) and a select reports where
  its ray met a real surface as `XrSurface { point, normal }`: tap to place.
- **Tracked spaces are places groups follow.** `group({ follow })` puts a group on the
  head (`headSpace()`), a hand joint (`jointSpace(hand, joint)`), a controller's grip or
  ray (`controllerSpace(hand, space)`), an anchor or a detected plane, each frame, in the
  world, whatever its parent; it is hidden while the session has no pose for the space
  (and outside a session), and its own transform returns when it stops following.
  pmndrs/xr's `createGetXRSpaceMatrix` (`space.ts`) places objects on spaces the same
  way. This covers joint poses as data without a Message per frame: the Model says what
  rides on a fingertip, and the session moves it.
- **Anchors and planes are data both ways.** `xr({ anchors: [xrAnchor({ id, position,
  rotation })] })` asks the session to anchor those places (`frame.createAnchor` in the
  player's space, as pmndrs/xr's `requestXRAnchor`): made when listed, made again when
  moved, deleted when gone, and followed with `anchorSpace(id)`. An anchor stays where it
  was in the room as the session learns it, so after a glide it may no longer be where
  the scene first said. `xr({ planes: true })` asks for plane detection and reports
  every detected plane (id, orientation, label, pose in the scene, outline) as
  `XrPlanes` whenever what it reports changes, compared by content because runtimes
  differ on `lastChangedTime` (IWER moves it every frame); `planeSpace(id)` follows one.
- **DOM overlay is the scene's element.** `xr({ domOverlay: true })` asks for
  `dom-overlay` (optionally) rooted on the scene's element, as `buildXRSessionInit` roots
  it on the element it is given; anchors are always asked for, optionally, since a scene
  may place them mid-session.
- **Inputs are drawn.** `xr({ showInputs })` (on by default) draws each source's ray and
  each tracked hand's 25 joints as spheres, as three's `XRHandPrimitiveModel`, in a group
  the kernel leaves alone; pmndrs/xr loads controller and hand models from a CDN instead.

## Consequences

- An app keeps "can present / entering / presenting" in its Model, offers the button only
  when supported, and learns of the end even when the user leaves through the headset.
- Tests run real sessions headlessly with IWER (a test-only dependency). iwer 2.5.0 loses
  offset reference spaces (it treats the `XRRigidTransform` as a matrix), so the test page
  shims that one emulator method.
- Tests drive controllers, sticks, a squeeze, tracked hands and their pinches, and an AR
  session whose hit tests a synthetic floor answers (IWER asks a "synthetic environment
  module" for them; the test page installs one that intersects y = 0).
- Gliding is the session's (`xr({ glide })`, after pmndrs/xr's controller locomotion: the
  left stick moves where the head faces, the right turns, smoothly or by snaps), so it
  needs no Message per frame; `XrMoved` reports where it stopped and `glided(xr, moved)`
  keeps that in the Model, which wins whenever it changes the origin itself.
- The IWER tests follow the head, a controller grip, a fingertip (once hands replace
  the controllers), an anchor and a detected table (the synthetic environment tracks one
  plane), and see every following group hidden when the session ends. IWER has no DOM
  overlay, so that is checked only in the session request.
- Detected meshes (`xr({ meshes: true })`, `mesh-detection`) are reported as `XrMeshes`
  (id, label, pose) and followed with `meshSpace(id)`, as planes are, but their geometry
  is lent to the scene's store rather than sent: `xrMesh(id)` draws it with any
  material, built from `vertices` and `indices` as pmndrs/xr's `updateXRMeshGeometry`
  builds it, again only when the arrays change (IWER moves `lastChangedTime` every
  frame), and taken back when the mesh is lost or the session ends. The IWER test's
  environment detects a one-triangle couch.

## Since: the teleport arc

`xr({ teleportArc: teleportArc({ targets }) })` puts pmndrs/xr's teleport pointer
(`packages/xr/src/teleport.ts` and `vanilla/default.ts` at `0e1acd8`) on one hand, the
left by default, leaving the other to point:

- **The arc is the core's, pure:** `arcAim` keeps the controller's yaw and pitch, dipped
  10° and clamped between straight down and 49.5° up (its roll dropped), `easeAim` catches
  up over 100 ms, `arcPoints` places pmndrs/xr's quadratic Bézier (from (0, 0, 0) through
  (0, 0, −8) to (0, −20, −15), 20 segments) there, `arcHit` finds the first segment that
  meets something, and `teleportOrigin` moves the origin so the head, not the origin,
  stands over the landing, on its floor.
- **The session draws it,** like gliding, with no Message per frame: while the arc's
  hand holds select, its segments are cast at the nodes keyed in `targets` and drawn up
  to the landing, with a ring there. Letting go over a target reports `XrTeleported {
  hand, point, origin }`, and `teleported(xr, event)` keeps the new origin.
- **The arc's hand selects for the arc,** as pmndrs/xr's teleport pointer takes its
  source's select: it neither clicks nor reports AR surfaces. Its aim still hovers.

Evidence: `packages/effect-three/test/teleportArc.test.ts` (the curve against three's
`QuadraticBezierCurve3`, the aim's dip, clamp and dropped roll, the easing, the first hit,
the head over the landing, the event and equality) and the IWER session in
`packages/effect-three-foldkit/e2e/xr.test.ts` (no arc until select is held; held, it
reaches the floor ahead of the player; let go, one `XrTeleported` and no click, with the
origin that puts the head over the ring). The XR room uses it in VR.
