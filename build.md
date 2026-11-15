# Task: Configure and Build RepLog as an Android APK Using Expo EAS

You are working on my existing **RepLog gym workout tracker**, built with React Native and Expo using **JavaScript, not TypeScript**.

Your task is to prepare the project for an Android APK build using **Expo Application Services (EAS)** so I can install the app directly on my Android phone.

## 1. Inspect the Existing Project

Before making changes:

- Inspect the project structure, `package.json`, `app.json` or `app.config.js`, and any existing `eas.json`.
- Determine whether Expo is configured correctly.
- Check whether EAS Build has already been configured.
- Identify the current Expo SDK version and any potential dependency compatibility issues.
- Preserve the existing app functionality, UI, database, SQLite data structure, and installed dependencies wherever possible.
- Do not recreate the project or replace working configuration unnecessarily.

## 2. Configure EAS Build

- Check whether `eas-cli` is installed. If not, tell me the command needed to install it globally.
- If EAS authentication is required, ask me to log in using `eas login`. Never request or store my password or access tokens.
- If EAS is not configured, guide me through `eas build:configure`.
- Create or update `eas.json` with an Android preview profile that generates a directly installable APK.

Use this configuration as a reference, adapting it to any existing configuration instead of overwriting unrelated settings:

```json
{
  "build": {
    "preview": {
      "distribution": "internal",
      "android": {
        "buildType": "apk"
      }
    },
    "production": {}
  }
}
```

## 3. Verify Android Configuration

- Check that the Expo app configuration contains a valid, unique Android package identifier, such as `com.myname.replog`.
- If a package identifier already exists, preserve it unless there is a specific reason to change it.
- Check the app name, version, icons, and other required configuration.
- Ensure the project uses compatible Expo dependencies.
- Do not introduce TypeScript or migrate the project to another framework.
- Do not add unnecessary libraries or change the application's visual design.

## 4. Validate Before Building

Before starting the cloud build:

- Run the available project checks and inspect any errors.
- Run Expo dependency validation where appropriate.
- Fix only issues that prevent a successful build or reveal clear configuration problems.
- Explain any remaining warnings or errors.
- Do not claim the build succeeded unless the actual build result confirms it.

## 5. Build the Android APK

Once the project is ready, use:

```bash
eas build --platform android --profile preview
```

If the command requires authentication, account setup, project linking, or credential configuration, guide me through the required interactive steps.

The build should run through EAS cloud infrastructure. Do not switch to a different build system without explaining why and asking for approval.

## 6. Help Me Install the APK

After the build completes:

- Provide the actual EAS build URL and APK download link returned by the build process.
- Explain how to download the APK to my Android phone and install it.
- Mention that Android may ask me to allow installation from the browser or file manager.
- Explain how to install future builds over the existing app without losing local SQLite data, provided the package identifier, signing credentials, and database migration behavior remain compatible.
- Never promise that local data will survive an update without checking whether the app's installation identity and database migration behavior support it.

## 7. Important Rules

- Work directly in the existing project directory.
- Make minimal, necessary changes.
- Never delete application files or user data to make the build pass.
- Do not overwrite existing configuration blindly.
- Do not expose secrets, credentials, or tokens.
- Do not assume that EAS Update and EAS Build are interchangeable. Native code or native dependency changes generally require a new build.
- Do not start a production release or publish the app to an app store. I only want an installable Android APK for personal use.

## 8. Final Report

When finished, report:

1. What you inspected and changed.
2. Any configuration or dependency issues fixed.
3. Whether the build actually succeeded.
4. The APK download link, if the build succeeded.
5. Exact commands I should use to build another APK in the future.
6. Any remaining manual steps required from me.

**Start by inspecting the project. Do not immediately overwrite files or start the build before verifying the current setup. If you encounter a step that requires my login, interactive input, or approval, stop and tell me exactly what to do.**
