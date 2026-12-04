"""JSON stdin/stdout interface; file locations are selected by trusted server config."""
import argparse
import json
import sys
from pathlib import Path

from .demo import dataset
from .model import analyze, walk_forward


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["analyze", "walk-forward", "demo"])
    parser.add_argument("--dataset", type=Path)
    args = parser.parse_args()
    data = json.loads(args.dataset.read_text()) if args.dataset else dataset()
    if args.command == "demo":
        result = data
    elif args.command == "walk-forward":
        result = walk_forward(data)
        result["sensitivity"] = [walk_forward(data, mean_shrink=value) for value in (0.25, 0.75)]
    else:
        request = json.load(sys.stdin)
        data = request.get("dataset", data)
        result = analyze(data, request.get("cap"), request.get("amount", 10000), request.get("costs"))
    print(json.dumps(result, allow_nan=False, separators=(",", ":")))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, TypeError) as error:
        print(json.dumps({"status": "invalid", "reason": str(error)}))
        sys.exit(2)
