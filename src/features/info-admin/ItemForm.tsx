import { useState } from 'react';
import { Text, View } from 'react-native';
import type { z } from 'zod';

import { siteOf } from '../../../shared/content';
import { ChoiceField } from '../../ui/ChoiceField';
import { Button, TextField } from '../../ui/form';
import { useTheme } from '../../ui/theme';
import { SwitchRow } from '../settings/controls';
import { check, type Field, type Values } from './fields';

/** The fields of one item. What was typed stays until it is saved or cancelled. */
export function ItemForm({
  fields,
  schema,
  start,
  rest,
  busy,
  onSave,
  onCancel,
}: {
  fields: Field[];
  schema: z.ZodType;
  start: Values;
  /** Parts of the item the form doesn't show. */
  rest?: object;
  busy: boolean;
  onSave: (value: object) => void;
  onCancel?: () => void;
}) {
  const { palette, type } = useTheme();
  const [values, setValues] = useState(start);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (key: string) => (v: string | boolean) => {
    setValues((now) => ({ ...now, [key]: v }));
    // An old error would also hide where a corrected link goes.
    setErrors(({ [key]: _, ...others }) => others);
  };
  const save = () => {
    const checked = check(fields, schema, values, rest);
    setErrors('errors' in checked ? checked.errors : {});
    if ('value' in checked) onSave(checked.value);
  };
  const wrong = Object.keys(errors).length;
  return (
    <View style={{ gap: 12 }}>
      {fields.map((f) => {
        if (f.type === 'heading') {
          return (
            <Text
              key={f.key}
              accessibilityRole="header"
              style={[type.headline, { color: palette.ink, paddingTop: 12 }]}
            >
              {f.label}
            </Text>
          );
        }
        if (f.type === 'switch') {
          return (
            <SwitchRow
              key={f.key}
              indent={0}
              label={f.label}
              detail={f.hint}
              value={values[f.key] === true}
              onValueChange={set(f.key)}
            />
          );
        }
        if (f.type === 'choice') {
          return (
            <ChoiceField
              key={f.key}
              wrap
              label={f.label}
              options={f.options}
              value={String(values[f.key])}
              onChange={set(f.key)}
              error={errors[f.key]}
            />
          );
        }
        const value = String(values[f.key]);
        const site = f.type === 'url' ? siteOf(value.trim()) : null;
        const exact = f.type === 'url' || f.type === 'email';
        return (
          <TextField
            key={f.key}
            label={f.label}
            // Says where a link really goes, since some of them take money.
            hint={site ? `Goes to ${site}` : f.hint}
            error={errors[f.key]}
            value={value}
            onChangeText={set(f.key)}
            maxLength={f.max}
            multiline={f.type === 'long'}
            keyboardType={
              f.type === 'url' ? 'url' : f.type === 'email' ? 'email-address' : 'default'
            }
            autoCapitalize={exact ? 'none' : 'sentences'}
            autoCorrect={!exact}
          />
        );
      })}
      {wrong > 0 ? (
        <Text aria-live="polite" style={[type.callout, { color: palette.danger }]}>
          {errors[''] ?? `Check ${wrong === 1 ? 'the field' : `the ${wrong} fields`} marked above.`}
        </Text>
      ) : null}
      <Button label="Save" onPress={save} busy={busy} />
      {onCancel ? <Button kind="quiet" label="Cancel" onPress={onCancel} disabled={busy} /> : null}
    </View>
  );
}
