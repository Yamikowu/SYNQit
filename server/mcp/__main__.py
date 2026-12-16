"""Run by the Host: python -m server.mcp --database /absolute/path/practice.sqlite3."""
import argparse
import logging
import sys
from pathlib import Path

from server.mcp.server import ROOT, create_mcp_server

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--database", type=Path, default=ROOT / "evaluation/records/practice.sqlite3")
    args = parser.parse_args()
    logging.basicConfig(stream=sys.stderr, level=logging.WARNING)
    create_mcp_server(args.database).run(transport="stdio")
