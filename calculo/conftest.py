"""Configuração do pytest: inclui a pasta dados no caminho de importação."""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
