import { Plural } from '@lingui/react/macro';
import { useEffect, useRef } from 'react';

import { useRequiredEnvelopeSigningContext } from '../document-signing/envelope-signing-provider';
import { EnvelopeSignerCompleteDialog } from './envelope-signing-complete-dialog';

/**
 * The "fields remaining" count and the "Next field" / "Complete" control.
 *
 * Shared by the signing header and the floating viewer toolbar so both always
 * show the same count and behave the same.
 */
export const EnvelopeSignerFieldProgress = () => {
  const { recipientFieldsRemaining } = useRequiredEnvelopeSigningContext();

  return (
    <>
      <p className="mr-2 flex-shrink-0 text-muted-foreground text-sm">
        <Plural one="1 Field Remaining" other="# Fields Remaining" value={recipientFieldsRemaining.length} />
      </p>

      <EnvelopeSignerCompleteDialog />
    </>
  );
};

/**
 * The copy shown in the floating viewer toolbar.
 *
 * It is a pointer shortcut for the header control, so it is hidden from assistive technology and
 * taken out of the tab order: the header stays the single accessible control. This also keeps
 * upstream E2E tests working, which find the header button by its role and name.
 */
export const EnvelopeSignerToolbarFieldProgress = () => {
  const $container = useRef<HTMLDivElement>(null);

  // No dependency list: the dialog trigger is rendered by an upstream component that takes no
  // `tabIndex`, so it is set on the element after every render.
  useEffect(() => {
    for (const $button of $container.current?.querySelectorAll('button') ?? []) {
      $button.tabIndex = -1;
    }
  });

  return (
    <div ref={$container} aria-hidden="true" className="flex items-center whitespace-nowrap pl-1">
      <EnvelopeSignerFieldProgress />
    </div>
  );
};
