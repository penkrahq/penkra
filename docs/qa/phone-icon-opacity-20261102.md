# Q94 phone icon opacity

The existing iOS 1024×1024 Penkra icon had a transparent rounded-corner mask. Its background sample was taken from the existing opaque background, and the transparent edge was composited onto that color; the desktop icon was not changed. A 16-bit pixel comparison with the prior source verified all 1,005,455 previously opaque pixels were exactly unchanged (`/tmp/penkra-icon-compare.swift`); `sips` reports the resulting PNG has no alpha.

`xcodebuild archive` produced `/tmp/penkra-q94-icon.xcarchive` and `assetutil --info` reports the 1024×1024 `AppIcon` has `Opaque: true` (`/tmp/penkra-q94-icon-assetinfo.json`). App Store export succeeded to `/tmp/penkra-q94-icon-export/PenkraMobile.ipa` (`/tmp/penkra-q94-export.log`). Export also reported an expired Apple account session; successful export is not App Store Connect validation. The iPhone 18 was unavailable to Xcode, so installation and the requested phone-versus-desktop visual comparison remain open, as does App Store Connect validation.

The Q95 macOS 0.14.8 local candidate was built to `/tmp/penkra-q95-release`; `codesign --verify --deep --strict` and the local update-artifact smoke check passed (`/tmp/penkra-q95-mac-smoke.log`). The unnotarized local-sign app was rejected by `spctl`, which the local-build runbook treats as informational. It has not been installed or published.
