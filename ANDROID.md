# Wave Synesthesia Lab on Android

The app is the same lab as the website, wrapped with Capacitor. The score reader inside it is the v4.1 reader. The name on the home screen is Wave Synesthesia Lab.

## Install on a Windows phone, without a store

1. Copy `wave-synesthesia-lab-android-debug.apk` (or the release APK) onto the phone. A USB cable, email to yourself, or a shared folder all work.
2. On the phone, open the Files or Downloads app and tap the APK.
3. If Android asks you to allow this source, turn on installs from this app (or from unknown sources). The wording is under Settings, Apps, Special app access, Install unknown apps. Pick the app you used to open the file, and allow it.
4. Tap Install. When it finishes, open Wave Synesthesia Lab.
5. The first time you tap the screen, sound is allowed to start. The first time you use the microphone, the camera, or Take photo, Android asks for that permission. Allow it.

The debug APK is the one to use for a personal phone. A release APK is signed only when you provide a keystore. Put it outside the repo, and either export `KEYSTORE_FILE`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, and `KEY_PASSWORD`, or write those four values in an untracked `android/keystore.properties` (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`). `storeFile` may be an absolute path. Keep that keystore if you want a later build to install as an update.

## What the Play Store would still need

A Play Console account (a one-time registration fee), a listing with a description and screenshots, a privacy policy because the app uses the microphone and camera, and an app bundle (AAB) built from this project rather than the APK. Play App Signing can hold the upload key. This environment did not create a store listing or an AAB. Target SDK 35 is what this project compiles against, which is what current Play reviews expect. There is no account and no live listing here.

## Build again

Install a JDK 21 and the Android SDK (platform 35 and build-tools 35). From the project directory, after `npm install` and `npm run build`:

```bash
npx cap copy android
cd android
./gradlew assembleDebug
# Release signing reads KEYSTORE_* / KEY_* or android/keystore.properties.
./gradlew assembleRelease
```

`ANDROID_HOME` must point at the SDK. The debug APK is under `android/app/build/outputs/apk/debug/`. The release APK is under `android/app/build/outputs/apk/release/`.
