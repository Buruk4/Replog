# RepLog Local Data

RepLog stores workout records in `replog.db` through `expo-sqlite`.

Schema versioning uses `PRAGMA user_version`. Version `1` creates:

- `exercises`
- `workout_sessions`
- `workout_exercises`
- `sets`

Weights are stored canonically in kilograms as `sets.weight_kg`. The user's display preference is stored separately in AsyncStorage under `replog.weightUnit`, so switching between kilograms and pounds does not rewrite or corrupt historical workout records.
