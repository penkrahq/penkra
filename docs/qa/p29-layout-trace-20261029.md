# P29 layout trace, 2026-10-29

The Thread route now observes its chat column and, when the dock is expected open, its tab strip. On a missing or hidden surface it records route and IDs, mount state, bounds, dock selection and width, and the last root error-boundary error. When the surfaces return it records the before and after snapshots. It observes relevant layout changes and store transitions rather than polling.

In numbered Dev, a synthetic `visibility: hidden` on the marked chat column emitted the missing-surface trace; restoring visibility emitted the before/after recovery trace. The Dev surface was restored. Normal Thread navigation and opening and closing Apps kept the Thread and dock visible. The intermittent operator-reported blank was not reproduced; the synthetic change does not establish its cause. Continue observation with the trace and report the real cause before a blank-screen fix.

A second controlled check hid the chat column, clicked Apps, then restored the column. The missing-surface, Apps-click dock snapshots, and recovery records appeared as serialized JSON in `~/Penkra_Dev/.penkra/userdata/logs/desktop.log` at 10:02:26–10:02:41 UTC. The Apps click changed dock state while the synthetic hidden column remained hidden; this was a diagnostic exercise, not a reproduction of the reported defect.

After the incremental folder-invalidation change (`81e516fc8`), the live Dev accessibility tree showed the existing thread transcript, composer, thread tabs, Apps and Canvas tabs, and Apps content. Creating a draft in Default and returning to the existing thread kept the thread and panel surfaces present. This is a narrow live navigation check; it neither proves every folder update nor reproduces the intermittent blank.
