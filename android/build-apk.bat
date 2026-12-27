@echo off
rem Builds the Android app. Double-click; the finished file appears next to the project's README.
setlocal
cd /d "%~dp0"
if not defined JAVA_HOME if exist "%ProgramFiles%\Android\Android Studio\jbr\bin\java.exe" set "JAVA_HOME=%ProgramFiles%\Android\Android Studio\jbr"
if not defined JAVA_HOME where java >nul 2>nul
if not defined JAVA_HOME if errorlevel 1 goto nojava
if not defined ANDROID_HOME if exist "%LOCALAPPDATA%\Android\Sdk" set "ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk"
if not defined ANDROID_HOME if not exist local.properties goto nosdk
call gradlew.bat assembleDebug
if errorlevel 1 goto failed
copy /y app\build\outputs\apk\debug\app-debug.apk ..\Anaiyan.apk >nul
if errorlevel 1 goto failed
echo.
echo DONE. Send this file to the phone and open it there:
for %%i in ("%~dp0..\Anaiyan.apk") do echo %%~fi
goto end
:nojava
echo Java was not found. Install Android Studio from https://developer.android.com/studio and run this again.
goto end
:nosdk
echo The Android tools were not found. Open Android Studio once so it can install them, then run this again.
goto end
:failed
echo.
echo The build did not finish. Send a screenshot of this window to Claude.
:end
echo.
pause
