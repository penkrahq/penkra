import { IconCircle, IconPlus } from "@tabler/icons-react";
import type { ReactNode } from "react";

import { IconActionTooltip } from "~/components/foundations/icon-action-tooltip/IconActionTooltip";

import { ButtonSend } from "../button-send/ButtonSend";
import { HarnessSelectorShared } from "../harness-selector-shared/HarnessSelectorShared";

export interface ComposerActionsProps {
  applicationLeading?: ReactNode;
  applicationTrailing?: ReactNode;
  disabled?: boolean;
  onAttach?: () => void;
  onMode?: () => void;
  pencilComponentId?: "JwTiI" | "BtaMG";
  showHarness?: boolean;
}

export function ComposerActions({
  applicationLeading,
  applicationTrailing,
  disabled = false,
  onAttach,
  onMode,
  pencilComponentId = "JwTiI",
  showHarness = true,
}: ComposerActionsProps) {
  if (applicationLeading !== undefined || applicationTrailing !== undefined) {
    return (
      <div
        className="flex h-[26px] w-full min-w-0 items-center gap-1"
        data-pencil-component={pencilComponentId}
      >
        {applicationLeading ? (
          <div className="flex min-w-0 shrink items-center gap-1">{applicationLeading}</div>
        ) : null}
        <span className="min-w-0 flex-1" />
        {applicationTrailing ? (
          <div className="flex shrink-0 items-center gap-1">{applicationTrailing}</div>
        ) : null}
      </div>
    );
  }

  return (
    <div
      className="flex h-[26px] w-full items-center gap-1"
      data-pencil-component={pencilComponentId}
    >
      <IconActionTooltip
        ariaLabel="Attach files"
        label="Attach files"
        shortcut=""
        {...(onAttach === undefined ? {} : { onClick: onAttach })}
      >
        <IconPlus />
      </IconActionTooltip>
      <span className="min-w-2 flex-1" />
      {showHarness ? <HarnessSelectorShared /> : null}
      <IconActionTooltip
        ariaLabel="Change mode"
        label="Change mode"
        shortcut=""
        {...(onMode === undefined ? {} : { onClick: onMode })}
      >
        <IconCircle className="size-[13px]" />
      </IconActionTooltip>
      <ButtonSend disabled={disabled} />
    </div>
  );
}
