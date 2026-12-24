#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

platform=${1:?Pass android or ios}
results=maestro-results
mkdir -p "$results"
git rev-parse HEAD >"$results/checkout-sha.txt"

node maestro/fixture.mjs >"$results/fixture.log" 2>&1 &
fixture_pid=$!
npx expo start --localhost --port 8081 >"$results/metro.log" 2>&1 &
metro_pid=$!
trap 'kill "$fixture_pid" "$metro_pid" 2>/dev/null || true' EXIT

curl --fail --silent --show-error --retry 30 --retry-delay 1 --retry-connrefused \
  "$EXPO_PUBLIC_API_URL/rooms" >"$results/rooms.json"
curl --fail --silent --show-error --retry 60 --retry-delay 1 --retry-connrefused \
  http://127.0.0.1:8081/status >"$results/metro-status.txt"

case "$platform" in
  android)
    adb reverse tcp:8765 tcp:8765
    adb reverse tcp:8081 tcp:8081
    adb shell getprop >"$results/android-device.txt"
    if ! npx expo run:android --no-bundler 2>&1 | tee "$results/build.log"; then
      if ! grep -q 'Received status code 429 from server' "$results/build.log"; then
        exit 1
      fi
      echo 'Gradle dependency download was rate-limited. Retrying the build in 30 seconds.' | tee -a "$results/build.log"
      sleep 30
      npx expo run:android --no-bundler 2>&1 | tee -a "$results/build.log"
    fi
    ;;
  ios)
    runtime="com.apple.CoreSimulator.SimRuntime.iOS-$(xcrun --sdk iphonesimulator --show-sdk-version | tr . -)"
    simulator=$(xcrun simctl list devices available -j | jq -er --arg runtime "$runtime" '
      [.devices[$runtime][]? | select(.name | startswith("iPhone"))][0].udid')
    npx expo prebuild --platform ios --no-install 2>&1 | tee "$results/build.log"
    pod install --project-directory=ios 2>&1 | tee -a "$results/build.log"
    workspace=ios/AuraMuseumDev.xcworkspace
    derived_data="${RUNNER_TEMP:?}/maestro-ios-build"
    RCT_NO_LAUNCH_PACKAGER=true xcodebuild -workspace "$workspace" -scheme AuraMuseumDev \
      -configuration Debug -destination "id=$simulator" -derivedDataPath "$derived_data" \
      COMPILER_INDEX_STORE_ENABLE=NO build 2>&1 | tee -a "$results/build.log"
    xcrun simctl boot "$simulator"
    xcrun simctl bootstatus "$simulator" -b
    xcrun simctl list devices booted >"$results/ios-device.txt"
    xcrun simctl install "$simulator" "$derived_data/Build/Products/Debug-iphonesimulator/AuraMuseumDev.app"
    # Bundle Metro lạnh đầu tiên trên runner iOS có lúc quá 3 phút (đã đo 214 giây), vượt mức chờ home-heading của
    # Maestro. Mở app một lần để Metro đóng gói đúng bundle app sẽ xin, đợi xong (tối đa 10 phút) rồi mới chạy
    # Maestro: lần mở sau lấy bundle từ bộ nhớ của Metro.
    xcrun simctl launch "$simulator" com.auramuseum.mobile >/dev/null
    for _ in $(seq 1 120); do
      grep -q 'iOS Bundled' "$results/metro.log" && break
      sleep 5
    done
    grep 'iOS Bundled' "$results/metro.log" || echo 'Metro has not finished the iOS bundle yet; Maestro will keep waiting.'
    xcrun simctl terminate "$simulator" com.auramuseum.mobile || true
    ;;
  *)
    echo "Unsupported Maestro platform: $platform" >&2
    exit 2
    ;;
esac

# The Android emulator runs with animations disabled. iOS uses its default setting.
motion=full
if [[ "$platform" == android ]]; then
  motion=reduced
fi
# The hosted simulator can stall inside GL without any JS log. Periodic stacks show where.
if [[ "$platform" == ios ]]; then
  (for n in $(seq 1 12); do sleep 15; sample AuraMuseumDev 2 -file "$results/ios-sample-$n.txt" >/dev/null 2>&1 || true; done) &
fi
if maestro test -e MOTION="$motion" --debug-output "$results/debug" --test-output-dir "$results/artifacts" \
  --format junit --output "$results/junit.xml" maestro/ 2>&1 | tee "$results/maestro.log"; then
  exit 0
fi

maestro hierarchy >"$results/hierarchy.log" 2>&1 || true
case "$platform" in
  android)
    adb logcat -d -t 1500 -s ReactNativeJS ReactNative AndroidRuntime Expo >"$results/android-logcat.log" 2>&1 || true
    adb exec-out screencap -p >"$results/screen.png" || true
    ;;
  ios)
    xcrun simctl spawn "$simulator" log show --last 5m \
      --predicate 'process == "AuraMuseumDev" OR eventMessage CONTAINS "com.auramuseum.mobile"' \
      >"$results/ios-app.log" 2>&1 || true
    xcrun simctl io "$simulator" screenshot "$results/screen.png" || true
    ;;
esac
exit 1
