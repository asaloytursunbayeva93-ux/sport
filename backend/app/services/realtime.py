"""WebSocket markazi: o'yin chatlari (xonalar) va foydalanuvchi bildirishnomalari."""
import asyncio
import json
import logging
from collections import defaultdict

from fastapi import WebSocket

log = logging.getLogger(__name__)


class Hub:
    def __init__(self):
        self.users: dict[int, set[WebSocket]] = defaultdict(set)
        self.rooms: dict[int, set[WebSocket]] = defaultdict(set)
        self.loop: asyncio.AbstractEventLoop | None = None

    def attach_loop(self):
        self.loop = asyncio.get_running_loop()

    async def connect(self, ws: WebSocket, user_id: int):
        await ws.accept()
        self.users[user_id].add(ws)

    def disconnect(self, ws: WebSocket, user_id: int):
        self.users[user_id].discard(ws)
        for room in self.rooms.values():
            room.discard(ws)

    def join(self, ws: WebSocket, game_id: int):
        self.rooms[game_id].add(ws)

    def leave(self, ws: WebSocket, game_id: int):
        self.rooms[game_id].discard(ws)

    async def _send(self, targets: set[WebSocket], payload: dict):
        data = json.dumps(payload, ensure_ascii=False)
        for ws in list(targets):
            try:
                await ws.send_text(data)
            except Exception:  # noqa: BLE001 — uzilgan ulanish
                targets.discard(ws)

    def _dispatch(self, coro):
        """Sinxron (thread) koddan ham, async koddan ham xavfsiz chaqirish."""
        if not self.loop:
            coro.close()
            return
        try:
            running = asyncio.get_running_loop()
        except RuntimeError:
            running = None
        if running is self.loop:
            self.loop.create_task(coro)
        else:
            asyncio.run_coroutine_threadsafe(coro, self.loop)

    def push_user(self, user_id: int, payload: dict):
        if self.users.get(user_id):
            self._dispatch(self._send(self.users[user_id], payload))

    def push_room(self, game_id: int, payload: dict):
        if self.rooms.get(game_id):
            self._dispatch(self._send(self.rooms[game_id], payload))


hub = Hub()
