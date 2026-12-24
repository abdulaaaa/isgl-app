import type { Ref } from 'react';

import { TextField } from '../../ui/form';

/** The part of a text input that a form needs: somewhere to send the cursor. */
export type Focusable = { focus: () => void };

/** TextField passes a ref through to its input, though its props don't name one. */
export function Field({
  inputRef,
  ...props
}: React.ComponentProps<typeof TextField> & { inputRef: Ref<Focusable> }) {
  return <TextField {...props} {...({ ref: inputRef } as object)} />;
}
