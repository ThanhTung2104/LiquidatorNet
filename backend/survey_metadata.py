"""Provenance for the actual backend source, including uncommitted edits."""
from pathlib import Path
import hashlib
import json
import subprocess

ROOT = Path(__file__).resolve().parent.parent

def provenance():
    paths = sorted((ROOT / 'backend').glob('*.py'))
    hashes = {p.relative_to(ROOT).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
              for p in paths}
    def git(*args):
        try:
            return subprocess.check_output(['git', *args], cwd=ROOT, text=True,
                                           stderr=subprocess.DEVNULL).strip()
        except (OSError, subprocess.CalledProcessError):
            return 'unknown'
    return dict(commit=git('rev-parse', 'HEAD'),
                working_tree_dirty=bool(git('status', '--porcelain', '--', 'backend', 'src/Survey.jsx')),
                source_digest=hashlib.sha256(json.dumps(hashes, sort_keys=True).encode()).hexdigest(),
                source_hashes=hashes, model_config='baseline-2026-11-29',
                enable_prob_learning=False, enable_reaction_noise=False,
                reaction_ms=100, period_seconds=24, borrow_missing_only=True,
                price_schedule='0:1800;8:1700;16:1600',
                cb_rate_annual=.0325, cr_rate_annual=.08,
                budget_b_m0_usdc=0, budget_b_m1_m2_usdc=90)
