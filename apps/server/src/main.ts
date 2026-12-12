/**
 * CliConfig - CLI/runtime bootstrap service definitions.
 *
 * Defines startup-only service contracts used while resolving process config
 * and constructing server runtime layers.
 *
 * @module CliConfig
 */
import OS from "node:os";
import { Config, Data, Effect, FileSystem, Layer, Option, Path, Schema, Context } from "effect";
import { Command, Flag } from "effect/cli";
import { NetService } from "@penkra/shared/Net";
import {
  optionalBooleanEnvironmentConfig,
  optionalBooleanFlag,
  resolveBooleanConfig,
  type BooleanFlagInput,
} from "@penkra/shared/cli";
import {
  DEFAULT_PORT,
  deriveServerPaths,
  normalizeHttpsPublicOrigin,
  preparePrivateServerPaths,
  remoteAccessPolicyError,
  resolveCanonicalWorkspaceRoots,
  resolveStaticDir,
  ServerConfig,
  type RuntimeMode,
  type ServerConfigShape,
} from "./config";
import { fixPath, resolveBaseDir } from "./os-jank";
import { Open } from "./open";
import { ServerAuth } from "./auth/Services/ServerAuth";
import * as SqlitePersistence from "./persistence/Layers/Sqlite";
import { makeServerApplicationLayers } from "./serverLayers";
import { startThreadRetentionJob } from "./threadRetention.ts";
import { ThreadReads } from "./cleanCore/ThreadReads";
import { ThreadPublisher, ThreadPublisherLive } from "./cleanCore/ThreadPublisher.ts";
import { stopOrphanedOpenCodeServers } from "./provider/orphanedOpenCodeServers.ts";
import { ensurePinnedProviderRuntimes } from "./provider/ensurePinnedProviderRuntimes";
import { ProviderAdapterRegistry } from "./provider/Services/ProviderAdapterRegistry";
import { ProviderInstallationRepository } from "./persistence/Services/ProviderInstallations";
import { ProviderConnectionLoginCoordinator } from "./provider/Services/ProviderConnectionLoginCoordinator";
import { Server } from "./effectServer";
import { ServerLoggerLive } from "./serverLogger";
import { runStartupStage } from "./startupTiming";
import { ServerSettingsService } from "./serverSettings";
import { DesktopRemoteCredentials } from "./remoteLink/desktopCredentials";
import { startDesktopRemoteRuntime } from "./remoteLink/desktopRuntime";
import { RemotePairingControl } from "./remoteLink/pairingControl";
import { RemoteDevicesControl } from "./remoteLink/devicesControl";
import { RemoteViewingState } from "./remoteLink/viewingState";
import { RelayTeardownStalled } from "./remoteLink/sessionRelay";

// Per-request traffic; lifecycle events (opened, closed, failed, cancelled) are logged.
const QUIET_REMOTE_SESSION_EVENTS = new Set(["received", "sent", "upload", "download", "response-sent"]);
import { formatHostForUrl, isLoopbackHost, isWildcardHost } from "./startupAccess";
import { AnalyticsServiceLayerLive } from "./telemetry/Layers/AnalyticsService";
import { AnalyticsService } from "./telemetry/Services/AnalyticsService";
import { ensureDefaultSpaces } from "./cleanCore/navigation";
import {
  consumeDesktopParentPidFromEnvironment,
  waitForDesktopParentDisconnect,
} from "./desktopParentLifecycle";

export class StartupError extends Data.TaggedError("StartupError")<{
  readonly message: string;
  readonly cause?: unknown;
}> {}

const DESKTOP_SHUTDOWN_TOKEN_ENV_KEY = "PENKRA_DESKTOP_SHUTDOWN_TOKEN";

function consumeDesktopShutdownTokenFromProcessEnvironment(): string | undefined {
  const matchingKeys =
    process.platform === "win32"
      ? Object.keys(process.env).filter(
          (key) => key.toUpperCase() === DESKTOP_SHUTDOWN_TOKEN_ENV_KEY,
        )
      : [DESKTOP_SHUTDOWN_TOKEN_ENV_KEY];
  let token: string | undefined;

  for (const key of matchingKeys) {
    token ??= process.env[key];
    delete process.env[key];
  }

  return token;
}

interface CliInput {
  readonly mode: Option.Option<RuntimeMode>;
  readonly port: Option.Option<number>;
  readonly host: Option.Option<string>;
  readonly penkraHome: Option.Option<string>;
  readonly devUrl: Option.Option<URL>;
  readonly publicUrl: Option.Option<URL>;
  readonly allowInsecureRemote: BooleanFlagInput;
  readonly noBrowser: BooleanFlagInput;
  readonly authToken: Option.Option<string>;
  readonly autoBootstrapProjectFromCwd: BooleanFlagInput;
  readonly logProviderEvents: BooleanFlagInput;
  readonly logWebSocketEvents: BooleanFlagInput;
}

/**
 * CliConfigShape - Startup helpers required while building server layers.
 */
export interface CliConfigShape {
  /**
   * Current process working directory.
   */
  readonly cwd: string;

  /**
   * Apply OS-specific PATH normalization.
   */
  readonly fixPath: Effect.Effect<void>;

  /**
   * Resolve static web asset directory for server mode.
   */
  readonly resolveStaticDir: Effect.Effect<string | undefined>;
}

/**
 * CliConfig - Service tag for startup CLI/runtime helpers.
 */
export class CliConfig extends Context.Service<CliConfig, CliConfigShape>()(
  "penkra/main/CliConfig",
) {
  static readonly layer = Layer.effect(
    CliConfig,
    Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      return {
        cwd: process.cwd(),
        fixPath: Effect.sync(fixPath),
        resolveStaticDir: resolveStaticDir().pipe(
          Effect.provideService(FileSystem.FileSystem, fileSystem),
          Effect.provideService(Path.Path, path),
        ),
      } satisfies CliConfigShape;
    }),
  );
}

const CliEnvConfig = Config.all({
  mode: Config.String("PENKRA_MODE").pipe(
    Config.option,
    Config.map(
      Option.match<RuntimeMode, string>({
        onNone: () => "web",
        onSome: (value) => (value === "desktop" ? "desktop" : "web"),
      }),
    ),
  ),
  port: Config.Port("PENKRA_PORT").pipe(Config.option, Config.map(Option.getOrUndefined)),
  host: Config.String("PENKRA_HOST").pipe(Config.option, Config.map(Option.getOrUndefined)),
  penkraHome: Config.String("PENKRA_HOME").pipe(Config.option, Config.map(Option.getOrUndefined)),
  devUrl: Config.URL("VITE_DEV_SERVER_URL").pipe(Config.option, Config.map(Option.getOrUndefined)),
  publicUrl: Config.URL("PENKRA_PUBLIC_URL").pipe(Config.option, Config.map(Option.getOrUndefined)),
  allowInsecureRemote: optionalBooleanEnvironmentConfig("PENKRA_ALLOW_INSECURE_REMOTE"),
  noBrowser: optionalBooleanEnvironmentConfig("PENKRA_NO_BROWSER"),
  authToken: Config.String("PENKRA_AUTH_TOKEN").pipe(
    Config.option,
    Config.map(Option.getOrUndefined),
  ),
  desktopShutdownToken: Config.String("PENKRA_DESKTOP_SHUTDOWN_TOKEN").pipe(
    Config.option,
    Config.map(Option.getOrUndefined),
  ),
  autoBootstrapProjectFromCwd: optionalBooleanEnvironmentConfig(
    "PENKRA_AUTO_BOOTSTRAP_PROJECT_FROM_CWD",
  ),
  logProviderEvents: optionalBooleanEnvironmentConfig("PENKRA_LOG_PROVIDER_EVENTS"),
  logWebSocketEvents: optionalBooleanEnvironmentConfig("PENKRA_LOG_WS_EVENTS"),
});

const ServerConfigLive = (input: CliInput) =>
  Layer.effect(
    ServerConfig,
    Effect.gen(function* () {
      const cliConfig = yield* CliConfig;
      const { findAvailablePort } = yield* NetService;
      const env = yield* CliEnvConfig.pipe(
        Effect.mapError(
          (cause) =>
            new StartupError({ message: "Failed to read environment configuration", cause }),
        ),
      );
      const liveProcessDesktopShutdownToken = yield* Effect.sync(
        consumeDesktopShutdownTokenFromProcessEnvironment,
      );

      const mode = Option.getOrElse(input.mode, () => env.mode);

      const port = yield* Option.match(input.port, {
        onSome: (value) => Effect.succeed(value),
        onNone: () => {
          if (env.port) {
            return Effect.succeed(env.port);
          }
          if (mode === "desktop") {
            return Effect.succeed(DEFAULT_PORT);
          }
          return findAvailablePort(DEFAULT_PORT);
        },
      });

      const devUrl = Option.getOrElse(input.devUrl, () => env.devUrl);
      const configuredPublicUrl = Option.getOrUndefined(input.publicUrl) ?? env.publicUrl;
      const publicUrl = configuredPublicUrl
        ? (normalizeHttpsPublicOrigin(configuredPublicUrl) ?? undefined)
        : undefined;
      if (configuredPublicUrl && publicUrl === undefined) {
        return yield* new StartupError({
          message:
            "PENKRA_PUBLIC_URL/--public-url must be an HTTPS root origin without credentials, path, query, or fragment (for example https://penkra.example.com).",
        });
      }
      const allowInsecureRemote = resolveBooleanConfig(
        input.allowInsecureRemote,
        env.allowInsecureRemote,
        false,
      );
      const configuredHome = Option.getOrUndefined(input.penkraHome) ?? env.penkraHome;
      const baseDir = yield* resolveBaseDir(configuredHome);
      const userHomeDir = OS.homedir();
      const derivedPaths = yield* deriveServerPaths(baseDir, devUrl);
      yield* Effect.try({
        try: () => preparePrivateServerPaths(derivedPaths),
        catch: (cause) =>
          new StartupError({ message: "Failed to secure Penkra's local state directory", cause }),
      });
      const noBrowser = resolveBooleanConfig(input.noBrowser, env.noBrowser, mode === "desktop");
      const authToken = Option.getOrUndefined(input.authToken) ?? env.authToken;
      const desktopShutdownToken = env.desktopShutdownToken ?? liveProcessDesktopShutdownToken;
      const autoBootstrapProjectFromCwd = resolveBooleanConfig(
        input.autoBootstrapProjectFromCwd,
        env.autoBootstrapProjectFromCwd,
        mode === "web",
      );
      // Provider event NDJSON logging is helpful for debugging, but it is too
      // expensive to keep enabled on the streaming hot path by default.
      const logProviderEvents = resolveBooleanConfig(
        input.logProviderEvents,
        env.logProviderEvents,
        false,
      );
      // Keep websocket payload logging opt-in in dev. Terminal/TUI traffic is
      // high-volume enough that automatic logging adds noticeable CPU and I/O.
      const logWebSocketEvents = resolveBooleanConfig(
        input.logWebSocketEvents,
        env.logWebSocketEvents,
        false,
      );
      const staticDir = devUrl ? undefined : yield* cliConfig.resolveStaticDir;
      // Omitting Node's host listens on an unspecified address, which exposes
      // the server beyond the local machine on common platforms. Keep every
      // mode loopback-only unless remote access is explicit and authenticated.
      const host = Option.getOrUndefined(input.host) ?? env.host ?? "127.0.0.1";
      const remotePolicyError = remoteAccessPolicyError({
        host,
        authToken,
        devUrl,
        publicUrl,
        allowInsecureRemote,
      });
      if (remotePolicyError) {
        return yield* new StartupError({
          message: remotePolicyError,
        });
      }

      const { homeDir, chatWorkspaceRoot } = yield* resolveCanonicalWorkspaceRoots({
        homeDir: userHomeDir,
      });

      const config: ServerConfigShape = {
        mode,
        port,
        cwd: cliConfig.cwd,
        homeDir,
        chatWorkspaceRoot,
        host,
        baseDir,
        ...derivedPaths,
        staticDir,
        devUrl,
        publicUrl,
        allowInsecureRemote,
        noBrowser,
        authToken,
        desktopShutdownToken,
        autoBootstrapProjectFromCwd,
        logProviderEvents,
        logWebSocketEvents,
      } satisfies ServerConfigShape;

      return config;
    }),
  );

const LayerLive = (input: CliInput) => {
  const { runtimeServicesLayer, providerLayer } = makeServerApplicationLayers();

  return Layer.empty.pipe(
    Layer.provideMerge(runtimeServicesLayer),
    Layer.provideMerge(providerLayer),
    Layer.provideMerge(ThreadPublisherLive),
    Layer.provideMerge(SqlitePersistence.layerConfig),
    Layer.provideMerge(ServerLoggerLive),
    Layer.provideMerge(AnalyticsServiceLayerLive),
    Layer.provideMerge(ServerConfigLive(input)),
  );
};

export const recordStartupHeartbeat = Effect.gen(function* () {
  const analytics = yield* AnalyticsService;
  const projectionSnapshotQuery = yield* ThreadReads;

  const { threadCount, folderCount } = yield* projectionSnapshotQuery.getCounts().pipe(
    Effect.catch((cause) =>
      Effect.logWarning("failed to gather startup projection counts for telemetry", { cause }).pipe(
        Effect.as({
          threadCount: 0,
          folderCount: 0,
        }),
      ),
    ),
  );

  yield* analytics.record("server.boot.heartbeat", {
    threadCount,
    folderCount,
  });
});

export function makeServerStartupLogData(config: ServerConfigShape): Record<string, unknown> {
  const safeConfig: Record<string, unknown> = { ...config };
  delete safeConfig.authToken;
  delete safeConfig.desktopShutdownToken;
  delete safeConfig.devUrl;

  return {
    ...safeConfig,
    devUrl: config.devUrl?.toString(),
    authEnabled: Boolean(config.authToken),
  };
}

const makeServerProgram = (input: CliInput) => {
  // Consume and arm this before any server layer can acquire the database. The
  // guard must cover startup as well as the steady-state HTTP server.
  const desktopParentPid = consumeDesktopParentPidFromEnvironment(process.env);
  const parentDisconnect =
    desktopParentPid === null
      ? Effect.never
      : Effect.logInfo("desktop parent lifecycle guard armed", {
          expectedParentPid: desktopParentPid,
          actualParentPid: process.ppid,
          ipcChannelAvailable: process.channel !== undefined,
          ipcConnected: process.connected,
        }).pipe(
          Effect.andThen(
            waitForDesktopParentDisconnect({
              parentProcess: process,
              expectedParentPid: desktopParentPid,
            }),
          ),
          Effect.tap(() =>
            Effect.sync(() => {
              const watchdog = setTimeout(() => process.exit(1), 4_000);
              watchdog.unref();
            }),
          ),
          Effect.tap(() =>
            Effect.logWarning("desktop parent disconnected; shutting down the backend cleanly"),
          ),
        );

  const serverProgram = Effect.gen(function* () {
    const cliConfig = yield* CliConfig;
    const { start, stopSignal } = yield* Server;
    const openDeps = yield* Open;
    const serverAuth = yield* ServerAuth;
    const serverSettings = yield* ServerSettingsService;
    const installationRepository = yield* ProviderInstallationRepository;
    const providerConnectionLoginCoordinator = yield* ProviderConnectionLoginCoordinator;
    yield* cliConfig.fixPath;

    const config = yield* ServerConfig;
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    yield* fs
      .remove(path.join(config.stateDir, "diagnostics"), { recursive: true, force: true })
      .pipe(
        Effect.catch((cause) =>
          Effect.logWarning("could not remove retired diagnostics files", { cause }),
        ),
      );
    if (!config.devUrl && !config.staticDir) {
      yield* Effect.logWarning(
        "web bundle missing and no VITE_DEV_SERVER_URL; web UI unavailable",
        {
          hint: "Run `bun run --cwd apps/web build` or set VITE_DEV_SERVER_URL for dev mode.",
        },
      );
    }

    yield* serverSettings.start;
    const providerAdapters = yield* ProviderAdapterRegistry;
    yield* Effect.promise(() => stopOrphanedOpenCodeServers({ stateDir: config.stateDir })).pipe(
      Effect.tap((pids) =>
        pids.length === 0
          ? Effect.void
          : Effect.logWarning("stopped OpenCode servers left by an earlier run", { pids }),
      ),
    );
    yield* runStartupStage(
      "provider-runtimes.ensure-pinned",
      ensurePinnedProviderRuntimes({
        stateDir: config.stateDir,
        settings: yield* serverSettings.getSettings,
        hasActiveProviderSession: (provider) =>
          providerAdapters.getByProvider(provider).pipe(
            Effect.flatMap((adapter) => adapter.listSessions()),
            Effect.map((sessions) => sessions.length > 0),
          ),
        installations: installationRepository,
      }),
    );
    yield* runStartupStage(
      "provider-connection-login.initialize",
      providerConnectionLoginCoordinator.initialize,
    );
    yield* runStartupStage("default-spaces.ensure", ensureDefaultSpaces);
    const startedServer = yield* runStartupStage("http-runtime.start", start);
    let stopRemote: Effect.Effect<void> = Effect.void;
    if (desktopParentPid !== null) {
      const address = startedServer.nodeServer.address();
      if (address && typeof address !== "string") {
        const loopback = address.address.includes(":") ? "[::1]" : "127.0.0.1";
        const pairing = yield* RemotePairingControl;
        const devices = yield* RemoteDevicesControl;
        const viewing = new RemoteViewingState();
        const runRemoteLog = Effect.runForkWith(yield* Effect.context<never>());
        const logRemote = (log: Effect.Effect<void>) => {
          try {
            runRemoteLog(log);
          } catch {
            /* Diagnostics do not own the remote runtime. */
          }
        };
        stopRemote = yield* startDesktopRemoteRuntime({
          relayUrl: process.env.PENKRA_REMOTE_RELAY_URL ?? "wss://relay.penkra.com/v1",
          origin: `http://${loopback}:${address.port}`,
          credentials: new DesktopRemoteCredentials(),
          approvals: pairing.approvals,
          onViewing: (phoneId, sessionId, threadId) => viewing.set(phoneId, sessionId, threadId),
          isViewing: (phoneId, threadId) => viewing.viewing(phoneId, threadId),
          publisher: yield* ThreadPublisher,
          devices,
          // These go to server.log: backend stdout is not kept for a Dock-launched app.
          observeSocket: (event) => {
            if (event.event === "opened" || event.event === "closed")
              logRemote(Effect.logInfo("[remote-link] relay", event));
          },
          observeReconnect: (state) => logRemote(Effect.logInfo("[remote-link] reconnect", state)),
          observeSession: (event) => {
            if (!QUIET_REMOTE_SESSION_EVENTS.has(event.event))
              logRemote(Effect.logInfo("[remote-link] session", event));
          },
          observeFailure: (error) =>
            logRemote(
              Effect.logError(
                "[remote-link] runtime failure",
                error instanceof RelayTeardownStalled
                  ? { kind: error.name, ...error.detail }
                  : { kind: error instanceof Error ? error.name : "unknown" },
              ),
            ),
        });
      } else {
        yield* Effect.logError("RemoteLink unavailable: the HTTP listener has no TCP address.");
      }
    }
    yield* startThreadRetentionJob();

    const localUrl = `http://localhost:${config.port}`;
    const bindUrl =
      config.host && !isWildcardHost(config.host)
        ? `http://${formatHostForUrl(config.host)}:${config.port}`
        : localUrl;
    const pairingBaseUrl = config.publicUrl?.origin ?? bindUrl;
    const startupPairingUrl =
      config.publicUrl || !isLoopbackHost(config.host)
        ? yield* serverAuth.issueStartupPairingUrl(pairingBaseUrl).pipe(
            Effect.mapError(
              (cause) =>
                new StartupError({
                  message: "Failed to create the remote-access startup pairing link.",
                  cause,
                }),
            ),
          )
        : undefined;

    yield* Effect.forkChild(recordStartupHeartbeat);
    yield* Effect.logInfo("Penkra running", makeServerStartupLogData(config));
    if (startupPairingUrl) {
      if (config.allowInsecureRemote && !config.publicUrl) {
        yield* Effect.logWarning(
          "INSECURE REMOTE ACCESS ENABLED: credentials and session traffic are unencrypted",
          {
            pairingUrl: startupPairingUrl,
            hint: "Use only on a trusted LAN. Configure PENKRA_PUBLIC_URL behind HTTPS for protected remote access.",
          },
        );
      }
      yield* Effect.logInfo(
        config.publicUrl
          ? "Remote access requires an authenticated owner session"
          : "Insecure remote pairing link created",
        {
          pairingUrl: startupPairingUrl,
          hint:
            isWildcardHost(config.host) && !config.publicUrl
              ? "Replace localhost in this one-time URL with the server's reachable hostname or IP."
              : "Open this one-time URL to establish the first owner session.",
        },
      );
    }

    if (!config.noBrowser) {
      const target = startupPairingUrl ?? config.devUrl?.toString() ?? bindUrl;
      yield* openDeps.openBrowser(target).pipe(
        Effect.catch(() =>
          Effect.logInfo("browser auto-open unavailable", {
            hint: `Open ${target} in your browser.`,
          }),
        ),
      );
    }

    // Drain the runtime while the provided application layer (especially
    // SQLite) is still alive. `ensuring` also covers parent-disconnect races
    // that interrupt this fiber before the HTTP stop signal arrives.
    return yield* stopSignal.pipe(
      Effect.ensuring(stopRemote.pipe(Effect.ensuring(startedServer.shutdown))),
    );
  });

  return Effect.raceFirst(serverProgram, parentDisconnect).pipe(
    Effect.scoped,
    Effect.provide(LayerLive(input)),
  );
};

/**
 * These flags mirrors the environment variables and the config shape.
 */

const modeFlag = Flag.Literals("mode", ["web", "desktop"]).pipe(
  Flag.withDescription("Runtime mode. `desktop` keeps loopback defaults unless overridden."),
  Flag.optional,
);
const portFlag = Flag.Int("port").pipe(
  Flag.withSchema(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 65535 }))),
  Flag.withDescription("Port for the HTTP/WebSocket server."),
  Flag.optional,
);
const hostFlag = Flag.String("host").pipe(
  Flag.withDescription("Host/interface to bind (for example 127.0.0.1, 0.0.0.0, or a Tailnet IP)."),
  Flag.optional,
);
const penkraHomeFlag = Flag.String("home-dir").pipe(
  Flag.withDescription("Base directory for all Penkra data (equivalent to PENKRA_HOME)."),
  Flag.optional,
);
const devUrlFlag = Flag.String("dev-url").pipe(
  Flag.withSchema(Schema.URLFromString),
  Flag.withDescription("Dev web URL to proxy/redirect to (equivalent to VITE_DEV_SERVER_URL)."),
  Flag.optional,
);
const publicUrlFlag = Flag.String("public-url").pipe(
  Flag.withSchema(Schema.URLFromString),
  Flag.withDescription(
    "HTTPS public root origin provided by a TLS-terminating reverse proxy (equivalent to PENKRA_PUBLIC_URL).",
  ),
  Flag.optional,
);
const allowInsecureRemoteFlag = optionalBooleanFlag("allow-insecure-remote", {
  description:
    "Explicitly allow unencrypted authenticated remote access on a trusted LAN (equivalent to PENKRA_ALLOW_INSECURE_REMOTE).",
});
const noBrowserFlag = optionalBooleanFlag("no-browser", {
  description: "Disable automatic browser opening.",
  negativeName: "browser",
  negativeDescription: "Enable automatic browser opening.",
});
const authTokenFlag = Flag.String("auth-token").pipe(
  Flag.withDescription("Auth token required for WebSocket connections."),
  Flag.withAlias("token"),
  Flag.optional,
);
const autoBootstrapProjectFromCwdFlag = optionalBooleanFlag("auto-bootstrap-project-from-cwd", {
  description: "Create a project for the current working directory on startup when missing.",
});
const logProviderEventsFlag = optionalBooleanFlag("log-provider-events", {
  description:
    "Emit native/canonical provider NDJSON logs for debugging (equivalent to PENKRA_LOG_PROVIDER_EVENTS).",
});
const logWebSocketEventsFlag = optionalBooleanFlag("log-websocket-events", {
  description:
    "Emit server-side logs for outbound WebSocket push traffic (equivalent to PENKRA_LOG_WS_EVENTS).",
  aliases: ["log-ws-events"],
});

const baseServerCommand = Command.make("penkra", {
  mode: modeFlag,
  port: portFlag,
  host: hostFlag,
  penkraHome: penkraHomeFlag,
  devUrl: devUrlFlag,
  publicUrl: publicUrlFlag,
  allowInsecureRemote: allowInsecureRemoteFlag,
  noBrowser: noBrowserFlag,
  authToken: authTokenFlag,
  autoBootstrapProjectFromCwd: autoBootstrapProjectFromCwdFlag,
  logProviderEvents: logProviderEventsFlag,
  logWebSocketEvents: logWebSocketEventsFlag,
}).pipe(Command.withDescription("Run the Penkra server."));

const serverCommand = baseServerCommand.pipe(
  Command.withHandler((input) => makeServerProgram(input)),
);

export const penkraCli = serverCommand;
