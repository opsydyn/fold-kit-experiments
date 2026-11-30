# Questmancer room WebSocket playtests

## Local qualification · 21 November 2026

Local Alchemy and Chromium run on 21 November 2026 at code commit `8f74ae6d`.
One DM and three players used separate browser contexts. The run used
synthetic Teams accounts and sample art.

- All four browsers made zero room or Party Ledger state reads during 12 idle seconds.
- Mira and Brasswick saw the reveal live. Wicket disconnected before the reveal and
  caught up on reconnect without a page reload.
- Player WebSocket frames carried room and published Ledger notices. Preparing the
  private backdrop and saving DM notes emitted no player notices.
- The removed player’s next state read was denied, and the browser cleared the room.

### Local playtest screenshots

The DM preview before reveal.

![The DM previews the private Moonwell backdrop](dm-backdrop-preview.png)

Wicket’s view during the forced disconnect.

![Wicket sees the Aurora Gate and the reconnecting status](player-reconnecting.png)

Wicket’s room view after reconnect.

![Wicket sees the revealed Moonwell Observatory](room-wicket.png)

The DM reviews the party entry before publishing.

![The DM sees the Moonwell recap and the Publish to party button](dm-party-preview.png)

The published entry in Wicket’s Party Ledger.

![The Party Ledger shows the Moonwell recap](party-ledger-wicket.png)

## Local inspector · 28 November 2026

These screenshots came from the localhost Chromium fixture with synthetic Teams
accounts and the Effect UI inspector enabled. The fixture asserted both field
diffs and checked that Wicket’s document stayed loaded through reconnect.
[Tagged connection state PR #234](https://github.com/opsydyn/fold-kit-experiments/pull/234)
and the [local inspector runbook](../../questmancer-staging.md#local-effect-ui-inspector)
describe the test.

### Reveal in Brasswick’s table

The `ObservedRoom` update changed `connection.room.backdrop.title` from The
Aurora Gate to The Moonwell Observatory and issued the room-title command.

![Local Effect UI inspector showing the room backdrop title changed from The Aurora Gate to The Moonwell Observatory](devtools-reveal-fields.png)

### Wicket reconnects

The `ObservedRoom` update changed `connection._tag` from `Reconnecting` to
`Live` and installed the current room.

![Local Effect UI inspector showing the connection tag change from Reconnecting to Live](devtools-reconnect-fields.png)

## Signed-in Teams staging · 28 November 2026

The DM, Mira, Brasswick and Wicket used distinct signed-in browser sessions
on the Staging qualification team. On build `7183178f`, each player moved
their assigned token. For the Violet Lantern Vault reveal, the DM had a private
preview, Brasswick saw the reveal live, and Wicket resumed from the workspace
and caught up. Mira’s already-open tab stayed on the previous room until
reloaded. On a second reveal, all three connected players updated live.
[Initial staging deployment](https://github.com/opsydyn/fold-kit-experiments/actions/runs/46129869411).

The DM saved and previewed a Ledger entry while all three Party Ledgers were
empty. After publish, each player saw the recap. The separate DM-only note
remained absent from the three player views.

[PR #226](https://github.com/opsydyn/fold-kit-experiments/pull/226) added
foreground resynchronization. The local four-seat regression deliberately
dropped Mira’s reveal notice while the socket still appeared open. The old
client stayed on the previous room after focus. The fixed client caught up
with the same document still mounted. [Main CI](https://github.com/opsydyn/fold-kit-experiments/actions/runs/46133184978).

On deployed build `3a06a55b`, returning Mira’s Firefox tab to the foreground
opened a new room WebSocket and fetched the current room and Party Ledger.
A second staging check left that same tab offline and in the background
while the DM revealed The Aurora Lens. Back in the tab, Mira still saw the
previous room while offline. Restoring the connection brought in the new
backdrop and the existing published recap. The persistent Network Monitor log
showed HTTP 101 for the socket, HTTP 200 for both state reads, and zero HTML
document requests during recovery.
[Verified staging deployment](https://github.com/opsydyn/fold-kit-experiments/actions/runs/46134305323).

The controlled regression establishes how a missed notice can leave an old
tab stale. The transport event behind the original missed reveal remains
unknown. The staging exercise used sample art and the approved staging seats.

The staging record is based on signed-in browser observations and the
deployment receipt. The screenshots in the local sections document the
controlled localhost fixture. The hosted deployment receipt verifies the
build and smoke checks. The browser observations establish the four-seat flow
and the same-document recovery.
