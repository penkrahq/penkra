# Desktop renderer resource investigation — 2026-10-31

The reported renderer PID 48566 and GPU PID 15686 had exited by the time of inspection; `sample 48566` confirmed the renderer was no longer running. Production Penkra had a newer main process and two newer renderer processes. One process snapshot showed the newer renderers at 4% and 0% CPU, respectively. The original process cannot now be profiled, and this short snapshot does not establish the cause or rule out recurrence. No window was reloaded for this inspection. If CPU rises again, capture a profile of the live offending renderer before restarting it.

At 19:23 UTC, a further snapshot of the current renderer processes showed the highest at 4.1% CPU, with the main two running for about 1 hour 34 minutes. The original report covered more than a day, so this does not rule out a later recurrence.

For the reported wrong App logos, a read-only audit of the current desktop installation inventory found 43 installation records; each had at least one supported, readable, nonempty icon file under the 256 KiB loader limit. This rules out a missing or oversized manifest icon for those records only. It does not establish that the displayed artwork is correct or identify which App or surface the operator meant; visual comparison remains open.

A further read-only comparison grouped installed records by App ID and name and hashed the first readable manifest icon. No group contained different icon bytes across its installed versions (26 distinct groups). This rules out a version-specific icon-byte mismatch within those groups; it does not establish what the operator expected or whether a presentation override or a different surface is wrong.
