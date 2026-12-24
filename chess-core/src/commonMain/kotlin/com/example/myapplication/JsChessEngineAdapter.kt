package com.example.myapplication

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.await

/**
 * Adapts a [JsChessEngine] (JS-side, Promise-returning) to the Kotlin
 * [ChessEngine] interface (suspend). The core's Stockfish move picker then
 * drives it transparently.
 *
 * The JS bridge returns only the UCI move, so [BestMoveResult.evaluationCp] is
 * always null and [ChessEngine.evaluate] keeps its default (null), which makes the
 * core fall back to material balance.
 */
internal class JsChessEngineAdapter(
    private val jsEngine: JsChessEngine,
) : ChessEngine {

    override suspend fun getBestMove(fen: String, thinkTimeMs: Long?): BestMoveResult? {
        val budgetMs = (thinkTimeMs ?: UciProtocolClient.DEFAULT_THINK_TIME_MS).toInt()
        val uci = try {
            jsEngine.getBestMove(fen, budgetMs).await()
        } catch (e: CancellationException) {
            throw e
        } catch (_: Throwable) {
            // A rejected promise can carry any JS value. Null hands the move to the CPU player;
            // letting it escape would leave Black never replying.
            null
        }
        return uci?.let { BestMoveResult(uci = it, evaluationCp = null) }
    }

    override fun close() {
        // JS engines own their own lifecycle (worker/process); nothing to free here.
    }
}
