"""HTTP API. Built on Starlette + Pydantic. Called by the backend only, never by the browser."""
import hmac, logging, os
from pydantic import BaseModel, Field, ValidationError
from starlette.applications import Starlette
from starlette.concurrency import run_in_threadpool
from starlette.exceptions import HTTPException
from starlette.middleware import Middleware
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse, Response
from starlette.routing import Route
from app.schemas.profile import Profile
from app.shared import taxonomy
from app.modules.career_discovery.engine import recommend
from app.modules.skill_gap.engine import analyze
from app.modules.github_evaluator.engine import GitHubError, evaluate, rate_status
from app.modules.resume_extractor.engine import MAX_FILE, ResumeError, extract
from app.modules.resume_generator.engine import TEMPLATES, build, preview
from app.shared import domains

log = logging.getLogger("evoltrixa.ai")
MAX_BODY = MAX_FILE + 100_000

class CareerRequest(BaseModel):
    profile: Profile
    limit: int = Field(6, ge=1, le=12)

class GapRequest(BaseModel):
    profile: Profile
    roles: list[str] = Field(max_length=12)

class GitHubLimitRequest(BaseModel):
    pass

class GitHubRequest(BaseModel):
    url: str = Field(max_length=300)

class SkillsRequest(BaseModel):
    profile: Profile

class ResumeRequest(BaseModel):
    profile: Profile
    template: str = "classic"
    sections: list[str] | None = None
    auto_fit: bool = True
    target_role: str = Field("", max_length=100)

def error(status, code, message):
    return JSONResponse({"error": {"code": code, "message": message}}, status)

async def body(request) -> bytes:
    data = bytearray()
    async for chunk in request.stream():
        data += chunk
        if len(data) > MAX_BODY: raise HTTPException(413, "Request body is too large.")
    return bytes(data)

def render(r):
    return build(r.profile, r.template, r.sections, r.auto_fit, r.target_role)

def preview_pages(r):
    pdf, notes = render(r)
    return {"pages": preview(pdf), "notes": notes}

def endpoint(model, fn):
    async def handler(request):
        req = model.model_validate_json(await body(request))
        result = await run_in_threadpool(fn, req)
        return result if isinstance(result, Response) else JSONResponse(result)
    return handler

async def extract_route(request):
    """Body is the raw file bytes; the type is detected from content, not the file name."""
    return JSONResponse(await run_in_threadpool(extract, await body(request)))

async def health(_):
    try:
        counts = {"skills": len(taxonomy.skills()), "roles": len(taxonomy.roles())}
    except taxonomy.DatasetError as e:
        return error(503, "dataset_unavailable", str(e))
    return JSONResponse({"status": "ok", "extractor": "layout-2", "analyzer": 3, "scoring": 2, "tailoring": 1, "github_token": bool(os.getenv("GITHUB_TOKEN")), **counts, "templates": list(TEMPLATES)})



class Auth(BaseHTTPMiddleware):
    async def reject(self, request, status, code, message):
        """Consume a bounded request body before rejecting it."""
        try:
            await body(request)

        except HTTPException:
            # Stop reading if the existing body limit is exceeded.
            return JSONResponse(
                {
                    "error": {
                        "code": "request_too_large",
                        "message": "Request body is too large.",
                    }
                },
                status_code=413,
                headers={"Connection": "close"},
            )

        return error(status, code, message)

    async def dispatch(self, request, call_next):
        # Health checks remain publicly accessible.
        if request.url.path == "/health":
            return await call_next(request)

        key = os.getenv("AI_SERVICE_KEY", "")

        # Fail closed if server authentication is not configured.
        if (
            len(key) != 64
            or any(
                c not in "0123456789abcdefABCDEF"
                for c in key
            )
        ):
            log.error(
                "AI service authentication is not configured correctly."
            )

            return await self.reject(
                request,
                503,
                "service_auth_unconfigured",
                "Service authentication is unavailable.",
            )

        provided_key = request.headers.get(
            "x-service-key", ""
        )

        # Use constant-time comparison for authentication.
        if not hmac.compare_digest(
            provided_key.encode("utf-8"),
            key.encode("utf-8"),
        ):
            return await self.reject(
                request,
                401,
                "unauthorized",
                "Missing or invalid service key.",
            )

        return await call_next(request)

def on(exc_type, status, code):
    async def handler(_, exc):
        return error(status, code, str(exc))
    return exc_type, handler

async def invalid(_, exc):
    return error(422, "validation_error", "; ".join(f"{'.'.join(map(str, e['loc']))}: {e['msg']}" for e in exc.errors()[:5]))

async def github_failed(_, exc):
    return error(exc.status, exc.code, str(exc))

async def http_failed(_, exc):
    return error(exc.status_code, "http_error", exc.detail)

async def crashed(_, exc):
    log.error("Unhandled error", exc_info=exc)
    return error(500, "internal_error", "The request could not be processed.")

app = Starlette(
    routes=[Route("/health", health),
            Route("/resume/extract", extract_route, methods=["POST"]),
            Route("/resume/generate", endpoint(ResumeRequest, lambda r: Response(render(r)[0], media_type="application/pdf")), methods=["POST"]),
            Route("/resume/preview", endpoint(ResumeRequest, preview_pages), methods=["POST"]),
            Route("/skills/categorize", endpoint(SkillsRequest, lambda r: {"domains": domains.DOMAINS, "groups": domains.group(r.profile.skills)}), methods=["POST"]),
            Route("/career/recommend", endpoint(CareerRequest, lambda r: recommend(r.profile, r.limit)), methods=["POST"]),
            Route("/skill-gap/analyze", endpoint(GapRequest, lambda r: analyze(r.profile, r.roles)), methods=["POST"]),
            Route("/github/limit", endpoint(GitHubLimitRequest, lambda r: rate_status()), methods=["POST"]),
            Route("/github/evaluate", endpoint(GitHubRequest, lambda r: evaluate(r.url)), methods=["POST"])],
    middleware=[Middleware(Auth)],
    exception_handlers=dict([(ValidationError, invalid), (GitHubError, github_failed), (HTTPException, http_failed),
                             (Exception, crashed), on(ResumeError, 422, "invalid_resume"),
                             on(taxonomy.DatasetError, 503, "dataset_unavailable"), on(ValueError, 422, "invalid_request")]))
