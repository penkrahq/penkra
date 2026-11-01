# Local SeaweedFS resource investigation — 2026-10-31

At 17:44 UTC, the restarted `penkra-local-seaweedfs` container used 0.17% CPU and 101 MiB; it was running image `chrislusf/seaweedfs:3.96`, started at 17:40 UTC, with no container restarts. This is a short observation and does not establish that the long-uptime spin is fixed. `penkra-backend/docker-compose.local.yml` currently sets no explicit volume-count cap.

At 19:23 UTC, after roughly 1 hour 43 minutes of uptime, a further single snapshot showed 0.07% CPU and 106.3 MiB. The earlier spin took much longer to appear, so this is not a long-uptime verification.

Upstream reports a similar delayed idle-CPU symptom in a newer single-process configuration ([issue 9045](https://github.com/seaweedfs/seaweedfs/issues/9045)) and a separate idle busy-poll regression in another newer version ([issue 10810](https://github.com/seaweedfs/seaweedfs/issues/10810)). Those reports do not establish the cause on this Mac or prove that changing image versions would fix it. Capture a CPU profile if this instance becomes hot again, then compare the actual stack with the upstream reports before changing versions. The plan lists the volume-growth fix as not scheduled.
