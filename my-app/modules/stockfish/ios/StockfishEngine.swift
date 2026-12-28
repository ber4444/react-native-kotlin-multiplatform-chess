internal import ChessKitEngine
import Foundation

/// Stockfish 17, run by ChessKitEngine on threads of the app's own process.
///
/// ChessKitEngine redirects the process's stdin and stdout to the engine, so there can only be one.
/// It starts with the first search and then stays, idle between searches, across JS reloads.
actor StockfishEngine {
  static let shared = StockfishEngine()

  /// Whether the app bundle holds the networks, which ChessKitEngine doesn't ship. Without them
  /// Stockfish answers its first search by calling `exit()`, which would take the app down.
  static let hasNetworks = networks.count == 2

  /// Stockfish 17's default networks by UCI option, copied here by `npm run prepare:assets`.
  private static let networks = [
    "EvalFile": "nn-1111cefa1111",
    "EvalFileSmall": "nn-37f18f62d772",
  ].compactMapValues { Bundle.main.url(forResource: $0, withExtension: "nnue")?.path }

  /// Every character a FEN can hold. UCI is newline-delimited, so anything else could smuggle
  /// extra commands into the engine. Same allowlist as the Android module.
  private static let fenCharacters = Set(
    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/ -")

  private static let startTimeout = Duration.seconds(10)
  /// How far past its think time a search may run, as in the core's UciProtocolClient.
  private static let replyGrace = Duration.seconds(5)

  private struct Question {
    let id: Int
    let isAnswer: (EngineResponse) -> Bool
    let continuation: CheckedContinuation<EngineResponse?, Never>
  }

  private let engine = Engine(type: .stockfish)
  private var responses: Task<Void, Never>?
  private var isReady = false
  private var lastSearch: Task<String?, Never>?
  private var question: Question?
  private var questionCount = 0

  /// Best move in UCI notation, or nil. Calls are queued: UCI allows one search at a time.
  func bestMove(fen: String, thinkTimeMs: Int) async -> String? {
    guard Self.hasNetworks, thinkTimeMs > 0 else { return nil }
    guard !fen.isEmpty, fen.allSatisfy(Self.fenCharacters.contains) else { return nil }
    let previous = lastSearch
    let search = Task {
      _ = await previous?.value
      return await self.search(fen: fen, thinkTimeMs: thinkTimeMs)
    }
    lastSearch = search
    return await search.value
  }

  private func search(fen: String, thinkTimeMs: Int) async -> String? {
    guard await start() else { return nil }
    // Stockfish takes `position` only once it is done with the previous search. So after this
    // readyok, the next bestmove answers this search, even if an earlier one was given up on.
    await engine.send(command: .position(.fen(fen)))
    guard await ask(.isready, within: Self.replyGrace, for: { $0 == .readyok }) != nil else {
      return nil
    }
    let answer = await ask(
      .go(movetime: thinkTimeMs),
      within: .milliseconds(thinkTimeMs) + Self.replyGrace,
      for: { if case .bestmove = $0 { true } else { false } }
    )
    guard case let .bestmove(move, _)? = answer else {
      await engine.send(command: .stop)
      return nil
    }
    return move == "(none)" ? nil : move
  }

  /// Starts the engine on the first call. If that takes too long, a later call picks it up.
  private func start() async -> Bool {
    if isReady { return true }
    if responses == nil {
      await engine.start()
      guard let stream = await engine.responseStream else { return false }
      responses = Task {
        for await response in stream { receive(response) }
      }
    }
    let deadline = ContinuousClock.now + Self.startTimeout
    while await !engine.isRunning {
      guard ContinuousClock.now < deadline else { return false }
      try? await Task.sleep(for: .milliseconds(20))
    }
    // ChessKitEngine sends these options too, but `isRunning` turns true before it has. Sending
    // them again here puts them ahead of the first search.
    for (option, path) in Self.networks {
      await engine.send(command: .setoption(id: option, value: path))
    }
    isReady = await ask(.isready, within: Self.startTimeout, for: { $0 == .readyok }) != nil
    return isReady
  }

  /// Sends `command` and waits for the response that answers it, or nil when time runs out.
  private func ask(
    _ command: EngineCommand,
    within timeout: Duration,
    for isAnswer: @escaping (EngineResponse) -> Bool
  ) async -> EngineResponse? {
    questionCount += 1
    let id = questionCount
    let timer = Task {
      try await Task.sleep(for: timeout)
      settle(id, with: nil)
    }
    defer { timer.cancel() }
    return await withCheckedContinuation { continuation in
      question = Question(id: id, isAnswer: isAnswer, continuation: continuation)
      Task { await engine.send(command: command) }
    }
  }

  private func receive(_ response: EngineResponse) {
    guard let question, question.isAnswer(response) else { return }
    settle(question.id, with: response)
  }

  private func settle(_ id: Int, with response: EngineResponse?) {
    guard let question, question.id == id else { return }
    self.question = nil
    question.continuation.resume(returning: response)
  }
}
