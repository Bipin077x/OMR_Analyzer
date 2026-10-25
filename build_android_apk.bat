@echo off
title Building OMR Manager Android APK
echo =======================================================
echo   OMR Manager (NDC Edition) - Android APK Builder
echo   Setting up environment and compiling APK...
echo =======================================================

set "JAVA_HOME=C:\Users\sabbi\AppData\Local\Java\jdk-17.0.12+7"
set "ANDROID_HOME=C:\Users\sabbi\AppData\Local\Android\Sdk"
set "Path=%JAVA_HOME%\bin;%Path%"

echo Generating latest NDC - OMR icons...
python backend/generate_ndc_icons.py

echo Copying latest web assets to Android project...
python copy_assets_to_android.py

echo Compiling clean Android APK with Gradle...
call "C:\Users\sabbi\AppData\Local\Gradle\gradle-8.10.2\bin\gradle.bat" -p ".\android_app" clean assembleDebug --no-daemon

if exist "android_app\app\build\outputs\apk\debug\app-debug.apk" (
    copy /Y "android_app\app\build\outputs\apk\debug\app-debug.apk" "OMR_Manager.apk"
    copy /Y "android_app\app\build\outputs\apk\debug\app-debug.apk" "static\OMR_Manager.apk"

    copy /Y "android_app\app\build\outputs\apk\debug\app-debug.apk" "OMR_QuickGrader.apk"
    copy /Y "android_app\app\build\outputs\apk\debug\app-debug.apk" "static\OMR_QuickGrader.apk"
    echo.
    echo =======================================================
    echo   SUCCESS! OMR Manager Android APK built successfully:
    echo   Location: %cd%\OMR_Manager.apk
    echo =======================================================
) else (
    echo.
    echo Build failed. Check the error messages above.
)

