import os
import secrets

from fastapi import Header, HTTPException


def internal_access(x_internal_token: str = Header(default="")):
    expected = os.getenv("AI_INTERNAL_TOKEN", "")
    if not expected or not secrets.compare_digest(
        x_internal_token.encode(), expected.encode()
    ):
        raise HTTPException(401, "Service authentication required")
