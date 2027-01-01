"""Tests never contact PubMed unless they opt in."""
import os

os.environ.setdefault("AIRA_LIVE_PUBMED", "false")
