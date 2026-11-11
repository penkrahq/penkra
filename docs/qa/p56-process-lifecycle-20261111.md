# P56 process lifecycle checks — 2026-11-11

- In the isolated Penkra Dev 2 instance, force-killed the desktop process while its backend was running. The original backend exited 0.12 seconds later, within the five-second target. The Dev 2 supervisor subsequently relaunched the instance.
- An isolated slow-`ps` reproduction showed a 20 ms server timer firing after 21–23 ms with asynchronous scanning; before the change it fired after approximately 1,006 ms. This is not the full 30-second Dev 2 conversation/send/catalog acceptance check.
- The macOS process identity helper built successfully and read the installed production backend's executable and entry-point arguments without signalling it.
- Started the installed backend executable with a disposable temporary data directory. The takeover check rejected its healthy owner, identified it after `SIGSTOP`, and successfully stopped it. This exercises the takeover functions against a real isolated installed backend; it does not exercise the desktop dialog or change the production instance.
- Pending: exercise conversation loading, a turn, and the model catalog while the Dev 2 backend is actively waiting on the 30-second wrapper; exercise the takeover dialog in an installed-app fixture and confirm the Dev 2 dialog does not offer it (Q101); verify the 10-second SIGTERM bound under a deliberately hung provider teardown.
