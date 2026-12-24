package com.example.myapplication

import kotlin.js.Promise
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout

/** Covers the interop facade the React Native app calls; the chess rules are tested upstream. */
class ChessSessionTest {
    private val session = ChessSession()

    @AfterTest
    fun tearDown() = session.close()

    @Test
    fun aNewSessionStartsFromTheInitialPosition() {
        val snapshot = session.getSnapshot()
        assertEquals(START_FEN, snapshot.fen)
        assertEquals("WHITE", snapshot.turn)
        assertEquals("NONE", snapshot.winState)
        assertEquals(16, snapshot.piecesWhite.size)
        assertEquals(16, snapshot.piecesBlack.size)
        assertFalse(snapshot.hasSelection)
    }

    @Test
    fun selectingAPieceListsItsLegalMovesAsRowColPairs() {
        session.selectSquare(6, 4)
        val moves = session.getSnapshot().legalMoves.toList().chunked(2).toSet()
        assertEquals(kotlin.collections.setOf(listOf(5, 4), listOf(4, 4)), moves)

        session.clearSelection()
        assertContentEquals(IntArray(0), session.getSnapshot().legalMoves)
    }

    @Test
    fun illegalMovesLeaveThePositionAlone() {
        session.playerMove(6, 4, 3, 4) // three squares forward
        session.playerMove(4, 4, 3, 4) // from an empty square
        session.playerMove(1, 4, 3, 4) // a Black pawn
        assertEquals(START_FEN, session.currentFen())
    }

    @Test
    fun aLegalMoveAnimatesFromItsStartToItsTarget() {
        session.playerMove(6, 4, 4, 4)
        val snapshot = session.getSnapshot()
        assertTrue(snapshot.fen.startsWith("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b"))
        assertTrue(snapshot.animating)
        assertEquals("PAWN", snapshot.animKind)
        assertEquals(
            listOf(6, 4, 4, 4),
            listOf(snapshot.animFromRow, snapshot.animFromCol, snapshot.animToRow, snapshot.animToCol),
        )

        session.resetGame()
        assertEquals(START_FEN, session.currentFen())
    }

    @Test
    fun theSceneHasOneInstancePerPieceAndCarriesTheSelection() {
        session.selectSquare(6, 4)
        val scene = session.currentScene()
        assertEquals(32, scene.pieces.size)
        assertEquals(32, session.currentSceneEncoded().split(";").size)
        assertTrue(scene.hasSelection)
        assertEquals(6 to 4, scene.selectedRow to scene.selectedCol)
    }

    @Test
    fun tapsPickASquareOnTheBoardAndMissOutsideIt() {
        session.cameraResize(16f / 9f)
        assertTrue(session.pickSquareFromRay(0.5f, 0.5f) in 0..63)
        assertEquals(-1, session.pickSquareFromRay(0f, 0f))
    }

    @Test
    fun anAttachedEnginePlaysBlacksReply() = runTest {
        val asked = CompletableDeferred<String>()
        session.attachEngine(engine { fen -> asked.complete(fen); Promise.resolve("e7e5") })
        val reply = replyTo { session.playerMove(6, 4, 4, 4) }
        assertTrue(asked.await().contains(" b "))
        assertTrue(reply.startsWith("rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w"), reply)
    }

    @Test
    fun theCpuPlayerRepliesWhenTheEngineHasNoMove() = runTest {
        session.attachEngine(engine { Promise.resolve(null) })
        val reply = replyTo { session.playerMove(6, 4, 4, 4) }
        assertTrue(reply.contains(" w "), reply)
    }

    @Test
    fun theCpuPlayerRepliesWhenTheEngineFails() = runTest {
        session.attachEngine(engine { Promise.reject(IllegalStateException("engine crashed")) })
        val reply = replyTo { session.playerMove(6, 4, 4, 4) }
        assertTrue(reply.contains(" w "), reply)
    }

    private fun engine(bestMove: (String) -> Promise<String?>): JsChessEngine =
        JsChessEngine { fen, _ -> bestMove(fen) }

    /** Plays White's move, ends its animation, and returns the FEN once Black has answered. */
    private suspend fun replyTo(move: () -> Unit): String {
        val answered = CompletableDeferred<String>()
        move()
        val unsubscribe = session.subscribe { if (it.turn == "WHITE") answered.complete(it.fen) }
        session.animationEnd()
        // Real time: the core runs on its own dispatcher, not on the test scheduler.
        return withContext(Dispatchers.Default) { withTimeout(10_000) { answered.await() } }
            .also { unsubscribe() }
    }

    private companion object {
        const val START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
    }
}
