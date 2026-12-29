// Renderers own voice activity only. Thread work comes directly from the backend.
import { useEffect } from "react";
import { useVoiceSessionStore } from "../voiceSessionCoordinator";

export function DesktopVoicePowerSync() {
  const active = useVoiceSessionStore(
    (state) => state.capture !== null || state.transcriptions.length > 0,
  );
  useEffect(() => {
    void window.desktopBridge?.power?.setVoiceActive(active).catch((error: unknown) => {
      console.warn("[desktop-power] Failed to synchronize voice activity.", error);
    });
  }, [active]);
  return null;
}
