"""Routes for AIRA's literature answers."""
import re
from typing import Literal
from pydantic import BaseModel, Field
from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
import json

from app.core.access import limited
from app.rag.answering import answer_question

router = APIRouter(prefix="/ai", tags=["Literature answers"])


class Question(BaseModel):
    question: str = Field(min_length=1, max_length=500)
    sample_id: str | None = Field(default=None, max_length=80, pattern=r"^[A-Za-z0-9_-]+$")
    audience: Literal["patient", "clinician"] = "patient"


@router.post("/answers", dependencies=[Depends(limited("answers"))])
def evidence_answer(question: Question):
    return answer_question(question)

@router.post("/answers/stream", dependencies=[Depends(limited("answers"))])
def stream_answer(question: Question):
    def events():
        yield json.dumps({"phase": "Searching literature"}) + "\n"
        result = answer_question(question)
        yield json.dumps({"phase": "Writing answer"}) + "\n"
        for word in result["answer"].split(" "):
            yield json.dumps({"text": word + " "}) + "\n"
        yield json.dumps({"result": result}) + "\n"
    return StreamingResponse(events(), media_type="application/x-ndjson",
                             headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"})

class Feedback(BaseModel):
    rating: Literal[-1, 1]
    audience: Literal["patient", "clinician"]
    pmids: list[str] = Field(max_length=5)


@router.post("/answers/feedback", status_code=204, dependencies=[Depends(limited("answers"))])
def save_feedback(feedback: Feedback):
    from fastapi import HTTPException, Response
    from app.core.logging import get_logger
    if not all(re.fullmatch(r"[1-9]\d{0,8}", pmid) for pmid in feedback.pmids):
        raise HTTPException(status_code=422, detail="Unknown citation")
    get_logger(__name__).info("literature_answer_feedback", rating=feedback.rating,
                              audience=feedback.audience, pmids=feedback.pmids)
    return Response(status_code=204)
