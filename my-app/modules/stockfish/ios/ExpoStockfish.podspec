require_relative 'static_spm_pod'

if Dir.glob(File.join(__dir__, 'Resources', '*.nnue')).empty?
  Pod::UI.warn '[ExpoStockfish] No Stockfish networks: run `npm run prepare:assets`, or Black plays the CPU fallback.'
end

Pod::Spec.new do |s|
  s.name           = 'ExpoStockfish'
  s.version        = '0.1.0'
  s.summary        = 'Stockfish 17 for iOS, run by ChessKitEngine'
  s.license        = 'GPL-3.0'
  s.author         = 'ber4444'
  s.homepage       = 'https://github.com/ber4444/react-native-kotlin-multiplatform-chess'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: s.homepage }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  # ChessKitEngine is only published as a Swift package. Same version as compose-multiplatform-chess.
  # Keep this the only pod that uses it: each one would link its own copy.
  spm_dependency(s,
    url: 'https://github.com/chesskit-app/chesskit-engine',
    requirement: { kind: 'exactVersion', version: '0.7.0' },
    products: ['ChessKitEngine']
  )
  # What the package's C++ needs. A static pod doesn't pass on the package's own linker settings.
  s.libraries = 'c++', 'z'

  s.source_files = '*.swift'
  # Copied into the app bundle, where ChessKitEngine and StockfishEngine.swift look for them.
  s.resources = 'Resources/*.nnue'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    # Together with `internal import ChessKitEngine`, hides the package from the app target. The app
    # imports this pod but can't find the package's C module: "missing required module".
    'SWIFT_ENABLE_LIBRARY_EVOLUTION' => 'YES'
  }
end
