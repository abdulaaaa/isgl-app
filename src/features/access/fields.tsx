import type { Ref } from 'react';
import { Platform } from 'react-native';

import { TextField } from '../../ui/form';

/** The part of a text input that a form needs: somewhere to send the cursor. */
export type Focusable = { focus: () => void };

/** TextField passes a ref through to its input, though its props don't name one. */
export function Field({
  inputRef,
  onEnter,
  ...props
}: React.ComponentProps<typeof TextField> & {
  inputRef: Ref<Focusable>;
  /** Enter on a keyboard sends the form. On phones "return" only closes the keyboard. */
  onEnter?: () => void;
}) {
  return (
    <TextField
      {...props}
      onSubmitEditing={Platform.OS === 'web' ? onEnter : undefined}
      {...({ ref: inputRef } as object)}
    />
  );
}
