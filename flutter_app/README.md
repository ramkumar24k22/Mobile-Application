# FirstPR Flutter Android App

A lightweight **Flutter** Android wrapper for the live **FirstPR** web application (`https://ramkumar24k22.github.io/Mobile-Application/public/dashboard.html`).

## Option 1: Download APK from GitHub Actions (No Local Setup Needed)
1. Go to the **Actions** tab on GitHub.
2. Open **Build FirstPR Flutter APK**.
3. Run the workflow (or open the latest green run).
4. Download **`FirstPR-release-apk`** (`app-release.apk`) from the **Artifacts** section.

## Option 2: Build Locally (Requires Flutter + Android SDK)
```powershell
cd FirstPR\flutter_app
flutter create --platforms=android --org com.firstpr .
flutter pub get
flutter build apk --release
```
Output APK: `build/app/outputs/flutter-apk/app-release.apk`
