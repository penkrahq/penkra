# Folder App thread-state correction

Production's desktop log repeatedly recorded `The App's current Thread no longer
exists.` in the shell and hosted App windows during the 2026-10-25 investigation.
Computer Use initially saw a normal sidebar while selecting Strategy did not
change the displayed chat. This is an observed concurrent symptom, not proof
that every unresponsive click was caused by this exception.

The exact exception is reproduced by invoking `DesktopThreadApiBridge`'s folder
state derivation with existing canonical clean-core rows, no mounted ChatView,
and an empty secondary projection map. All five initial cases failed before the
change, including running, waiting, failed, idle, and row filtering.

The bridge previously iterated the canonical thread list, then asked a second
projection for the same row. Its missing projection was treated as a deleted
chat. Background chats need not have that projection loaded. This contradicts
the existing single canonical thread-list design.

The corrected bridge derives background state from the canonical row already in
hand. It retains mounted composer handlers for immediate transient state, and
keeps an explicitly cleared mounted turn ID null. Queue length is read once per
row rather than searching the list again. No retry, guessed delay, extra UI,
alternate store or missing-row fallback was added.

The orphaned `lib/desktopThreadState.ts` projection-comparison helper and its five
tests were removed with that obsolete inference path. They are replaced by six
bridge-level cases covering all canonical phases, archived/deleted/other-folder
filtering, and mounted transient state. Existing thread-list, sidebar-row and
linked-thread target tests remain.

Initial related web check: four files, 22 passed. The mounted-state follow-up:
six bridge cases passed. Final verification is recorded with the commit. This
source record is not proof of a Production install or complete visual QA.
