# Moontalk Android App

Native Android debug app for the Moontalk voice gateway.

## Open In Android Studio

Open this directory as the Android project:

```text
walkmoon/apps/android
```

## Requirements

* Kotlin
* Jetpack Compose
* Min SDK 26+
* OkHttp WebSocket
* JDK 17
* Android SDK Platform 35

Pinned build versions:

* Android Gradle Plugin 8.7.3
* Gradle 8.9
* Kotlin 2.0.21
* Compose BOM 2024.12.01

Android Studio:

1. Open Settings.
2. Go to Build, Execution, Deployment > Build Tools > Gradle.
3. Set Gradle JDK to a JDK 17 install.
4. Sync the project.

Mac optional install:

```bash
brew install openjdk@17
```

Verify the active JDK before building:

```bash
java -version
./gradlew --version
```

Both commands should report a Java 17 runtime before running the Android build.

## Build

```bash
cd apps/android
./gradlew :app:assembleDebug
```

## Run

1. Start the Agent Server from the repo root:

```bash
bun run dev
```

2. Run the `app` configuration from Android Studio.
3. In the app, keep the default emulator URL:

```text
ws://10.0.2.2:8787/ws
```

4. Tap Connect, then Send Test.

Keep the Android app thin. It should capture voice, send recognized text to the Agent Server, and play concise TTS responses.
