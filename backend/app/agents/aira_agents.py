"""
AIRA Multi-Agent System (Artificial Intelligence Research Assistant)
====================================================================
Implements:
1. Computation Agent — Live statistical & benchmark metric queries.
2. Summarization Agent — Biomedical literature synthesis & report generation.
3. Classification Agent — Multi-modal patient risk reasoning.
4. AIRACoordinator — Multi-agent orchestration and thought trace execution.
"""
from __future__ import annotations

import asyncio
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional

from app.core.logging import get_logger
from app.rag.literature_store import search_literature, get_all_articles
from app.rag.llm_client import get_llm_client
from app.ml.baseline_loader import get_aggregated_benchmarks, load_baseline_shap_rankings
from app.ml.shap_engine import explain_single_sample
from app.ml.data_loader import load_dataset_df, preprocess_and_split
from app.ml.models import get_model_instance

logger = get_logger(__name__)


def _round(value):
    return None if value is None else round(value, 4)


def _benchmark_line(stats) -> str:
    """Describe recorded benchmark runs, or state that none are available."""
    if not stats:
        return "Cohort Benchmark: Unavailable."
    return (f"Cohort Benchmark: Mean ROC-AUC {stats['mean_auc']:.4f} ± {stats['std_auc']:.3f}, "
            f"Mean F1 {stats['mean_f1']:.4f} across {stats['experiment_count']} recorded runs.")


class ComputationAgent:
    """Agent specialized in quantitative data retrieval, metrics calculation, and benchmark queries."""

    name = "Computation Agent"
    role = "Quantitative Data Analyst & Benchmark Evaluator"

    async def execute(self, query: str, context: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        benchmarks = get_aggregated_benchmarks()
        shap_ranks = load_baseline_shap_rankings()

        xgb_auc = benchmarks.get("xgboost", {}).get("mean_auc")
        xgb_f1 = benchmarks.get("xgboost", {}).get("mean_f1")
        rf_auc = benchmarks.get("randomforest", {}).get("mean_auc")
        lr_auc = benchmarks.get("logisticregression", {}).get("mean_auc")

        raw_sample_id = (context or {}).get("sample_id")
        sample_pred = None
        proba_str = None
        if raw_sample_id:
            try:
                from app.routers.ml import predict_risk
                from app.schemas.ml import PredictRequest
                clean_id = str(raw_sample_id).strip().upper()
                sample_pred = await predict_risk(PredictRequest(model_name="xgboost", sample_id=clean_id))
                if sample_pred:
                    proba_str = f"{sample_pred.alzheimers_risk_probability * 100:.1f}%"
            except Exception as e:
                logger.warning("ComputationAgent could not compute sample prediction", error=str(e))

        top_taxa = [s["feature"] for s in shap_ranks[:5]] if shap_ranks else []

        findings = {
            "cohort_total_samples": 335,
            "cohort_total_subjects": 102,
            "species_profiled": 940,
            "total_features": 1044,
            "xgboost_mean_auc": _round(xgb_auc),
            "xgboost_mean_f1": _round(xgb_f1),
            "random_forest_mean_auc": _round(rf_auc),
            "logistic_regression_mean_auc": _round(lr_auc),
            "top_biomarkers": top_taxa,
            "sample_probability": proba_str,
        }

        output_text = (
            f"Primary Model: XGBoost\n"
            f"Model Prediction: {proba_str or 'Unavailable'} (uncalibrated AD probability, 1,044 features).\n"
            f"{_benchmark_line(benchmarks.get('xgboost'))}\n"
            f"Feature Space: 940 taxonomic species relative abundances with clinical host covariates.\n"
            f"Top Driving Cohort Biomarkers: {', '.join(top_taxa[:4]) or 'Unavailable'}."
        )

        return {
            "agent": self.name,
            "role": self.role,
            "output": output_text,
            "metrics": findings,
            "model_name": "XGBoost",
            "feature_count": 1044,
            "species_count": 940,
            "sample_count": 335,
            "subject_count": 102,
            "sample_probability": proba_str,
        }


class SummarizationAgent:
    """Agent specialized in biomedical literature review and scientific synthesis."""

    name = "Summarization Agent"
    role = "Biomedical Literature Synthesizer"

    def causal_sources(self, signals):
        """Groq may select a summary, never author citations or change estimates."""
        import json
        from app.rag.causal_index import search
        from app.rag.groq_client import get_groq_client
        docs = search("Alzheimer microbiome " + " ".join(r["feature"] for r in signals["taxon"][:3]))
        if not docs:
            return [], "unavailable"
        client = get_groq_client()
        if client.is_available:
            response = client.generate_text(
                prompt=json.dumps(dict(groups=signals, sources=docs)),
                system_instruction="Separate medication proxies from microbial signals. Select the most "
                "relevant contextual summary. Return only its PMID or NONE. No causal inference.",
                temperature=0, max_retries=1)
            if response.is_success and response.content:
                chosen = [d for d in docs if d["pmid"] == response.content.strip()]
                return chosen, "selected" if chosen else "abstained"
        return docs, "extractive"

    async def execute(self, query: str, context: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        lit_query = "gut microbiome dysbiosis short-chain fatty acids barrier integrity Alzheimer's disease"
        docs = search_literature(lit_query, top_k=3)
        llm = get_llm_client()

        llm_res = await llm.generate_completion(
            prompt=(
                "Synthesize key biomedical literature evidence regarding gut microbiome dysbiosis, "
                "bacterial lipopolysaccharide (LPS) endotoxemia, and short-chain fatty acid (SCFA) signaling in cognitive decline."
            ),
            context_docs=docs,
            intent="biomedical_research",
        )

        # Describe only the verified summaries that were actually retrieved.
        citations = [{"pmid": d["pmid"], "title": d["title"]} for d in docs]
        if docs:
            output_text = "Retrieved literature summaries (background only, not evidence about this sample):\n" + "\n".join(
                f"- PMID {d['pmid']}: {d['title']}. {d['abstract']}" for d in docs)
        else:
            output_text = "No verified literature summary was retrieved."

        return {
            "agent": self.name,
            "role": self.role,
            "output": output_text,
            "raw_literature_response": llm_res["response"],
            "citations": citations,
            "provider": llm_res.get("provider", "unknown"),
        }


class ClassificationAgent:
    """Agent specialized in patient sample risk interpretation and multi-modal diagnostic reasoning."""

    name = "Classification Agent"
    role = "Diagnostic Reasoning & Biomarker Specialist"

    def causal_groups(self, rows):
        """Keep measured attributions separate from population contrasts."""
        fields = ("feature", "tag", "raw_shap", "excluded_shap", "ate", "ci")
        return {kind: [{k: row.get(k) for k in fields} for row in rows if row["group"] == kind]
                for kind in ("proxy", "taxon", "core")}

    async def execute(self, query: str, context: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        raw_sample_id = (context or {}).get("sample_id", "DC001")
        sample_id = str(raw_sample_id).strip().upper()
        df = load_dataset_df()
        matching = df[df["Sample ID"] == sample_id]

        if matching.empty:
            return {
                "agent": self.name,
                "role": self.role,
                "sample_id": sample_id,
                "valid_sample": False,
                "output": f"Sample ID '{sample_id}' was not found in the ADAM research cohort repository.",
                "actual_diagnosis": None,
                "covariates": None,
            }

        sample_row = matching.iloc[0]
        actual_dx = int(sample_row.get("Alzheimers", 0))
        age = sample_row.get("age", 75.0)
        cfs = sample_row.get("clinical_frailty_scale", 5.0)
        malnut = sample_row.get("malnutrition_indicator_sco", 1.0)

        ml_pred = None
        proba_str = "unavailable"
        risk_level = "Unavailable"
        top_shap_desc = []
        supporting_points = []
        counter_points = []

        try:
            from app.routers.ml import predict_risk
            from app.schemas.ml import PredictRequest
            pred_res = await predict_risk(PredictRequest(model_name="xgboost", sample_id=sample_id))
            ml_pred = pred_res
            proba_str = f"{pred_res.alzheimers_risk_probability * 100:.1f}%"
            risk_level = pred_res.risk_level

            for c in pred_res.feature_contributions[:6]:
                if c.shap_value < 0:
                    supporting_points.append(f"{c.feature} (SHAP {c.shap_value:+.4f})")
                else:
                    counter_points.append(f"{c.feature} (SHAP {c.shap_value:+.4f})")
                top_shap_desc.append(f"{c.feature}: {c.shap_value:+.4f}")
        except Exception as err:
            logger.warning("Failed to execute ML prediction inside ClassificationAgent", error=str(err))

        if ml_pred is None:
            output_text = f"Sample {sample_id}: the XGBoost prediction is unavailable. No risk level was assigned."
        else:
            output_text = (
                f"Sample {sample_id} Model Output: {risk_level} (uncalibrated XGBoost probability {proba_str}).\n"
                f"Risk-decreasing contributions: {'; '.join(supporting_points[:2]) or 'none among the top features'}.\n"
                f"Risk-increasing contributions: {'; '.join(counter_points[:2]) or 'none among the top features'}.\n"
                f"These contributions explain the model score. They do not establish a diagnosis or a cause."
            )

        return {
            "agent": self.name,
            "role": self.role,
            "sample_id": sample_id,
            "valid_sample": True,
            "output": output_text,
            "predicted_probability": ml_pred.alzheimers_risk_probability if ml_pred else None,
            "predicted_risk_level": risk_level,
            "supporting_evidence": supporting_points,
            "counter_evidence": counter_points,
            "actual_diagnosis": actual_dx,
            "covariates": {
                "age": age,
                "cfs": cfs,
                "malnutrition": malnut,
            },
        }


class AIRACoordinator:
    """Orchestrator coordinating multi-agent collaborative workflows."""

    def __init__(self):
        self.comp_agent = ComputationAgent()
        self.summ_agent = SummarizationAgent()
        self.class_agent = ClassificationAgent()

    async def run_workflow(self, task_type: str, query: str, context: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        """Execute collaborative multi-agent reasoning chain with structured, non-repetitive consensus."""
        thought_trace = []
        start_time = datetime.now(timezone.utc).isoformat()
        sample_id = (context or {}).get("sample_id", "FB100")

        # Step 1: Computation Analysis
        comp_res = await self.comp_agent.execute(query, context)
        thought_trace.append({
            "step": 1,
            "agent": self.comp_agent.name,
            "action": "Querying recorded benchmark runs and quantitative metrics",
            "status": "completed",
            "result": comp_res["output"],
        })

        # Step 2: Literature Synthesis
        summ_res = await self.summ_agent.execute(query, context)
        thought_trace.append({
            "step": 2,
            "agent": self.summ_agent.name,
            "action": "Retrieving mechanistic evidence from PubMed literature corpus",
            "status": "completed",
            "result": summ_res["output"],
        })

        # Step 3: Diagnostic Reasoning
        class_res = await self.class_agent.execute(query, context)
        thought_trace.append({
            "step": 3,
            "agent": self.class_agent.name,
            "action": "Synthesizing evidence-integrated model reasoning and SHAP attributions",
            "status": "completed",
            "result": class_res["output"],
        })

        # Step 4: Final AIRA Synthesis (Concise ~150-250 words, completely non-repetitive)
        proba_val = class_res.get("predicted_probability")
        if proba_val is None:
            final_synthesis = (
                f"No model prediction is available for sample {sample_id}, so no risk level was assigned. "
                "This is not a clinical diagnosis."
            )
        else:
            decreasing = "; ".join(class_res["supporting_evidence"][:2]) or "none among the top features"
            increasing = "; ".join(class_res["counter_evidence"][:2]) or "none among the top features"
            cfs_val = class_res["covariates"]["cfs"]
            cfs_text = "not recorded" if cfs_val is None or cfs_val != cfs_val else f"{cfs_val:.0f}/9"
            cited = ", ".join(f"PMID {c['pmid']}" for c in summ_res["citations"]) or "none"
            final_synthesis = (
                f"The XGBoost model gives sample {sample_id} an uncalibrated AD probability of {proba_val * 100:.1f}% "
                f"({class_res['predicted_risk_level']}). Main risk-decreasing contributions: {decreasing}. "
                f"Main risk-increasing contributions: {increasing}. Recorded Clinical Frailty Scale: {cfs_text}. "
                f"Background literature retrieved: {cited}. It was not used to change the score. "
                "These are research-use statistical associations, not a clinical diagnosis."
            )

        return {
            "task_type": task_type,
            "query": query,
            "timestamp": start_time,
            "thought_trace": thought_trace,
            "final_synthesis": final_synthesis,
            "computation": comp_res.get("metrics", {}),
            "literature_synthesis": summ_res["output"],
            "diagnostic_assessment": class_res["output"],
            "sample_id": class_res.get("sample_id", sample_id),
            "actual_diagnosis": class_res.get("actual_diagnosis"),
            "citations": summ_res.get("citations", []),
            "structured_agents": {
                "computation": comp_res,
                "summarization": summ_res,
                "classification": class_res,
            },
        }


_COORDINATOR = AIRACoordinator()


def get_aira_coordinator() -> AIRACoordinator:
    """Return shared AIRA multi-agent coordinator singleton."""
    return _COORDINATOR
