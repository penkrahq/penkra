// FILE: ComposerVoiceButton.tsx
// Purpose: Renders the composer mic that starts a voice note.
// Layer: Chat composer presentation

import { MicIcon } from "~/lib/icons";
import { Button } from "../ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";

export function ComposerVoiceButton(props: { disabled?: boolean; onClick: () => void }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            size="icon-sm"
            variant="ghost"
            className="!size-[26px] shrink-0 rounded-full p-0 sm:!size-[26px]"
            disabled={props.disabled}
            aria-label="Voice input"
            onClick={props.onClick}
          />
        }
      >
        <MicIcon aria-hidden="true" className="size-4" />
      </TooltipTrigger>
      <TooltipPopup side="top">Voice input</TooltipPopup>
    </Tooltip>
  );
}
