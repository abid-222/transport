from collections import defaultdict
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

router = APIRouter(prefix="/ws", tags=["websocket"])


class TripConnectionManager:
    def __init__(self) -> None:
        self.rooms: dict[str, set[WebSocket]] = defaultdict(set)

    async def connect(self, trip_id: str, ws: WebSocket) -> None:
        await ws.accept()
        self.rooms[trip_id].add(ws)

    def disconnect(self, trip_id: str, ws: WebSocket) -> None:
        self.rooms[trip_id].discard(ws)

    async def broadcast_trip(self, trip_id: str, event: dict) -> None:
        dead: list[WebSocket] = []
        for ws in list(self.rooms[trip_id]):
            try:
                await ws.send_json(event)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.rooms[trip_id].discard(ws)


ws_manager = TripConnectionManager()


@router.websocket("/trips/{trip_id}")
async def trip_updates_ws(websocket: WebSocket, trip_id: str):
    await ws_manager.connect(trip_id, websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(trip_id, websocket)
