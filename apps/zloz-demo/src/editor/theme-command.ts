import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';

import { Message } from './message';
import { ThemePreference } from './model';
import { themePreferenceStorageKey } from './theme-preference';

export const LoadThemePreference = Command.make('LoadThemePreference', { args: {} }, () =>
  Effect.try(() => globalThis.localStorage.getItem(themePreferenceStorageKey)).pipe(
    Effect.match({
      onSuccess: (stored) =>
        Message.LoadedThemePreference({
          themePreference: Schema.is(ThemePreference)(stored) ? stored : 'system',
        }),
      onFailure: () => Message.LoadedThemePreference({ themePreference: 'system' }),
    }),
  ),
);

export const SaveThemePreference = Command.make(
  'SaveThemePreference',
  { args: { themePreference: ThemePreference } },
  ({ themePreference }) =>
    Effect.try(() =>
      globalThis.localStorage.setItem(themePreferenceStorageKey, themePreference),
    ).pipe(
      Effect.match({
        onSuccess: () => Message.CompletedColorSchemeSave(),
        onFailure: () => Message.FailedColorSchemeSave(),
      }),
    ),
);
