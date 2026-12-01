#!/usr/bin/env python3
"""Base.vn API Connector for TCR AI Office.

Usage:
    python3 base-connector.py wework projects
    python3 base-connector.py wework tasks <project_id>
    python3 base-connector.py request list [page]
    python3 base-connector.py hrm employees
    python3 base-connector.py workflow jobs <username>
"""

import json
import sys
import urllib.request
import urllib.parse
import ssl
import os

TOKENS_PATH = os.environ.get(
    "BASE_TOKENS_PATH",
    os.path.join(os.path.dirname(__file__), ".base-tokens.json"),
)
CA_BUNDLE = "/root/.ccr/ca-bundle.crt"

ENDPOINTS = {
    "wework": {
        "base": "https://wework.base.vn/extapi",
        "projects": "/v2/project/list",
        "tasks": "/v3/task/list",
    },
    "request": {
        "base": "https://request.base.vn/extapi",
        "list": "/v1/request/list",
    },
    "hrm": {
        "base": "https://hrm.base.vn/extapi",
        "employees": "/v1/employee/list",
    },
    "workflow": {
        "base": "https://workflow.base.vn/extapi",
        "jobs": "/v1/job/next",
    },
}


def load_tokens():
    with open(TOKENS_PATH) as f:
        return json.load(f)


def call_api(module, endpoint, extra_params=None):
    tokens = load_tokens()
    token = tokens.get(module)
    if not token:
        return {"error": f"No token for module: {module}"}

    cfg = ENDPOINTS.get(module)
    if not cfg:
        return {"error": f"Unknown module: {module}"}

    path = cfg.get(endpoint)
    if not path:
        return {"error": f"Unknown endpoint: {endpoint} for {module}"}

    url = cfg["base"] + path
    params = {"access_token_v2": token}
    if extra_params:
        params.update(extra_params)

    data = urllib.parse.urlencode(params).encode()
    req = urllib.request.Request(url, data=data, method="POST")
    req.add_header("Content-Type", "application/x-www-form-urlencoded")

    ssl_ctx = ssl.create_default_context()
    if os.path.exists(CA_BUNDLE):
        ssl_ctx = ssl.create_default_context(cafile=CA_BUNDLE)

    with urllib.request.urlopen(req, context=ssl_ctx, timeout=30) as resp:
        return json.loads(resp.read())


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)

    module = sys.argv[1]
    action = sys.argv[2]
    extra = {}

    if module == "wework" and action == "tasks" and len(sys.argv) > 3:
        extra["project_id"] = sys.argv[3]
        extra["limit"] = sys.argv[4] if len(sys.argv) > 4 else "50"
    elif module == "request" and action == "list":
        if len(sys.argv) > 3:
            extra["page"] = sys.argv[3]
    elif module == "workflow" and action == "jobs" and len(sys.argv) > 3:
        extra["username"] = sys.argv[3]

    result = call_api(module, action, extra)
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
