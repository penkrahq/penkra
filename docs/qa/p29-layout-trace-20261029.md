# P29 layout trace, 2026-10-29

The Thread route now observes its chat column and, when the dock is expected open, its tab strip. On a missing or hidden surface it records route and IDs, mount state, bounds, dock selection and width, and the last root error-boundary error. When the surfaces return it records the before and after snapshots. It observes relevant layout changes and store transitions rather than polling.

In numbered Dev, a synthetic `visibility: hidden` on the marked chat column emitted the missing-surface trace; restoring visibility emitted the before/after recovery trace. The Dev surface was restored. Normal Thread navigation and opening and closing Apps kept the Thread and dock visible. The intermittent operator-reported blank was not reproduced; the synthetic change does not establish its cause. Continue observation with the trace and report the real cause before a blank-screen fix.
