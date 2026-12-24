"""
A stand-in for the OpenAI API, for TESTS ONLY. It speaks the same protocol, and picks tools from simple text rules.

    python -m tests.fake_openai 9099
"""

import base64
import json
import math
import re
import struct
import sys

from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse, StreamingResponse

app = FastAPI()
app.state.requests = []
app.state.transcript = "open youtube"

# "do TOOL {json}; then TOOL {json}" runs those tools in order; anything else is answered with an echo.
STEP = re.compile(r"(\w+) (\{.*?\})(?=; then |$)")


def script(items):
    last = max((i for i, m in enumerate(items) if m.get("role") == "user"), default=0)
    content = items[last]["content"] if items else ""
    text = content if isinstance(content, str) else content[0]["text"]
    done = [m for m in items[last:] if m.get("type") == "function_call_output"]
    steps = STEP.findall(text[3:]) if text.startswith("do ") else []
    return text, steps, done


def output(items):
    text, steps, done = script(items)
    if len(done) < len(steps):
        name, args = steps[len(done)]
        return [{"type": "function_call", "id": f"fc_{len(items)}", "call_id": f"call_{len(items)}", "name": name, "arguments": args, "status": "completed"}]
    if done:
        last = done[-1]["output"]
        result = json.loads(last if isinstance(last, str) else last[0]["text"])
        reply = f"{result['status']}: {result['result']}"
    else:
        reply = f"You said: {text}. That is all."
    return [{"type": "message", "id": "msg_1", "role": "assistant", "status": "completed", "content": [{"type": "output_text", "text": reply, "annotations": []}]}]


def response(items_out, status="completed"):
    return {"id": "resp_1", "object": "response", "created_at": 0, "model": "fake", "status": status, "output": items_out,
            "parallel_tool_calls": False, "tool_choice": "auto", "tools": []}


@app.post("/v1/responses")
async def responses(request: Request):
    body = await request.json()
    app.state.requests.append(body)
    if any(t["type"] == "web_search" for t in body.get("tools", [])):
        return response([
            {"type": "web_search_call", "id": "ws_1", "status": "completed", "action": {"type": "search", "query": body["input"]}},
            {"type": "message", "id": "m", "role": "assistant", "status": "completed", "content": [{
                "type": "output_text", "text": "Cotton prices rose.",
                "annotations": [{"type": "url_citation", "url": "https://example.com/news", "title": "News", "start_index": 0, "end_index": 5}]}]},
        ])
    if not body.get("stream"):
        return response(output([{"role": "user", "content": body["input"]}]))
    if "make openai fail" in json.dumps(body["input"][-1]):
        return JSONResponse({"error": {"message": "bad key", "type": "invalid_request_error"}}, 401)
    items_out = output(body["input"])

    async def events():
        n = 0
        for item in items_out:
            if item["type"] == "message":
                for word in re.findall(r"\S+\s*", item["content"][0]["text"]):
                    n += 1
                    event = {"type": "response.output_text.delta", "delta": word, "item_id": "msg_1", "output_index": 0, "content_index": 0, "sequence_number": n, "logprobs": []}
                    yield f"event: {event['type']}\ndata: {json.dumps(event)}\n\n"
        done = {"type": "response.completed", "response": response(items_out), "sequence_number": n + 1}
        yield f"event: response.completed\ndata: {json.dumps(done)}\n\n"

    return StreamingResponse(events(), media_type="text/event-stream")


@app.post("/transcript")
async def set_transcript(request: Request):
    app.state.transcript = (await request.json())["text"]


@app.post("/v1/audio/transcriptions")
async def transcriptions(request: Request):
    form = await request.form()
    app.state.requests.append({"transcribe": {k: v if isinstance(v, str) else len(await v.read()) for k, v in form.multi_items()}})
    return {"text": app.state.transcript}


@app.websocket("/v1/realtime")
async def realtime(ws: WebSocket):
    await ws.accept()
    log = []
    app.state.requests.append({"realtime": log, "model": ws.query_params.get("model")})
    try:
        while True:
            event = await ws.receive_json()
            log.append(event)
            if event["type"] == "response.create":
                fmt = log[0]["session"]["audio"]["output"]["format"]["type"]
                for k in range(10):
                    pcm = b"".join(struct.pack("<h", int(6000 * math.sin((k * 2400 + i) / 9))) for i in range(2400)) if fmt == "audio/pcm" else b"\xff" * 160
                    await ws.send_json({"type": "response.output_audio.delta", "event_id": "e", "delta": base64.b64encode(pcm).decode(),
                                        "response_id": "r", "item_id": "i", "output_index": 0, "content_index": 0})
                await ws.send_json({"type": "response.output_audio_transcript.done", "event_id": "e", "transcript": "Hello, I am an AI assistant.",
                                    "response_id": "r", "item_id": "i", "output_index": 0, "content_index": 0})
                await ws.send_json({"type": "response.done", "event_id": "e", "response": {"id": "r", "object": "realtime.response", "status": "completed", "output": []}})
    except WebSocketDisconnect:
        pass


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, port=int(sys.argv[1]), log_level="warning")
