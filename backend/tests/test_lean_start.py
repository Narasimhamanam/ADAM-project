"""The free server has 512 MB. Starting it must not load libraries that only predictions or reports need."""
import json
import subprocess
import sys
from pathlib import Path

HEAVY = ["sklearn", "scipy", "xgboost", "shap", "numba", "matplotlib", "optuna", "google.genai", "groq"]


def loaded_after(code: str) -> set[str]:
    script = f"import json, sys\n{code}\nprint(json.dumps([name for name in {HEAVY} if name in sys.modules]))"
    done = subprocess.run([sys.executable, "-c", script], capture_output=True, text=True, timeout=120,
                          cwd=Path(__file__).resolve().parents[1])
    assert done.returncode == 0, done.stderr[-2000:]
    return set(json.loads(done.stdout.splitlines()[-1]))


def test_starting_the_api_loads_no_modelling_or_plotting_library():
    assert loaded_after("import app.main") == set()


def test_reading_the_cohort_loads_no_modelling_library():
    assert loaded_after("from app.ml.data_loader import load_dataset_df\nassert len(load_dataset_df()) == 335") == set()


def test_shared_logic_does_not_live_in_route_files():
    """Agents, models and reports may not import a route. Exporting recorded replies is the one exception."""
    app = Path(__file__).resolve().parents[1] / "app"
    allowed = {app / "main.py", app / "research" / "export_recorded.py"}
    users = [str(path.relative_to(app)) for path in app.rglob("*.py")
             if path not in allowed and path.parent != app / "routers" and "app.routers" in path.read_text("utf-8")]
    between = [str(path.relative_to(app)) for path in (app / "routers").glob("*.py")
               if path.name != "__init__.py" and "from app.routers." in path.read_text("utf-8")]
    assert users == [] and between == []
