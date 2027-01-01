"""Dedicated Causal-ADAM API. No reads or writes to baseline model caches."""
from functools import lru_cache
from pathlib import Path
from threading import Lock

from fastapi import APIRouter, Depends, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from pydantic import BaseModel, ConfigDict, Field

from app.core.access import limited
from app.research.causal_audit import NOTICE, load_audit


class AcademicRoute(APIRoute):
    def get_route_handler(self):
        handler = super().get_route_handler()

        async def checked(request):
            try:
                return await handler(request)
            except RequestValidationError:
                return JSONResponse(dict(disclaimer=NOTICE, detail="Invalid research input"), 422)
            except HTTPException as exc:
                return JSONResponse(dict(disclaimer=NOTICE, detail=exc.detail), exc.status_code, headers=exc.headers)
        return checked


router = APIRouter(prefix="/research/causal", tags=["Causal-ADAM v1"], route_class=AcademicRoute)
_lock = Lock()


@lru_cache(maxsize=1)
def _load():
    return load_audit()


def engine():
    with _lock:
        return _load()


class Sample(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    sample_id: str = Field(min_length=1, max_length=100)


class Change(Sample):
    feature: str = Field(min_length=1, max_length=256)
    value: float


@router.get("/audit")
def audit():
    return engine().report


@router.get("/literature")
def literature():
    """Recorded comparison of published genus directions with this cohort."""
    from app.research.rigor import ARTIFACT_DIR, load_report
    report = load_report(str(Path(ARTIFACT_DIR) / "literature_concordance.json"))
    if not report:
        raise HTTPException(404, "The literature comparison has not been generated")
    return report


@router.get("/sample/{sample_id}")
def sample(sample_id: str):
    try:
        return engine().sample(sample_id)
    except KeyError:
        raise HTTPException(404, "Unknown sample") from None


@router.post("/counterfactual", dependencies=[Depends(limited("predictions"))])
def counterfactual(change: Change):
    audit_engine = engine()
    try:
        return audit_engine.simulate(**change.model_dump())
    except KeyError:
        raise HTTPException(404, "Unknown sample") from None
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None


@router.post("/explain", dependencies=[Depends(limited("predictions"))])
def explain(body: Sample):
    from app.agents.aira_agents import get_aira_coordinator
    rows = sample(body.sample_id)["rows"]
    agents = get_aira_coordinator()
    groups = agents.class_agent.causal_groups(rows)
    sources, status = agents.summ_agent.causal_sources(groups)
    return dict(disclaimer=NOTICE, groups=groups, sources=sources, status=status,
                context="Medication proxies and microbial associations are distinct. "
                        "Literature provides background only. No individual causal effects inferred.")
