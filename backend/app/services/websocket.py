import asyncio
from typing import Any

from fastapi import WebSocket


RatePayload = dict[str, Any]


def rate_message(payload: RatePayload, event: str) -> dict[str, Any]:
    return {"type": "rate_update", "event": event, "data": payload}


class RateConnectionManager:
    def __init__(self) -> None:
        self.active_connections: set[WebSocket] = set()
        self._send_locks: dict[WebSocket, asyncio.Lock] = {}

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self.active_connections.add(websocket)
        self._send_locks[websocket] = asyncio.Lock()

    def disconnect(self, websocket: WebSocket) -> None:
        self.active_connections.discard(websocket)
        self._send_locks.pop(websocket, None)

    async def send_rate(self, websocket: WebSocket, payload: RatePayload, *, event: str) -> bool:
        lock = self._send_locks.get(websocket)
        if lock is None:
            return False
        try:
            async with lock:
                await websocket.send_json(rate_message(payload, event))
            return True
        except Exception:
            self.disconnect(websocket)
            return False

    async def broadcast(self, payload: RatePayload) -> None:
        for connection in list(self.active_connections):
            await self.send_rate(connection, payload, event="update")


manager = RateConnectionManager()
