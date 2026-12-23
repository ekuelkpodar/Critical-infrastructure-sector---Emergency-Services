"""`atlas` command line: migrations, seeding, ingestion, review and user administration."""
from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path

import typer
from sqlalchemy import select

from sector_core import models as m
from sector_core.db import session_scope
from sector_core.publication import ROLES
from sector_core.settings import REPO_ROOT, get_settings

from . import editorial

app = typer.Typer(no_args_is_help=True, add_completion=False, help="Emergency Services Intelligence Atlas administration")


@app.command()
def migrate(revision: str = "head") -> None:
    """Apply database migrations."""
    from alembic import command
    from alembic.config import Config

    url = get_settings().database_url
    if url.startswith("sqlite:///"):
        Path(url[len("sqlite:///"):]).parent.mkdir(parents=True, exist_ok=True)
    cfg = Config(str(REPO_ROOT / "alembic.ini"))
    cfg.set_main_option("script_location", str(REPO_ROOT / "database" / "migrations"))
    command.upgrade(cfg, revision)
    typer.echo(f"Database at revision {revision}")


@app.command()
def seed(quiet: bool = False) -> None:
    """Load reference content and committed data snapshots (idempotent)."""
    from .seed import run_seed

    with session_scope() as s:
        report = run_seed(s)
    if not quiet:
        typer.echo(json.dumps({k: v for k, v in report.items() if k != "warnings"}, indent=2, default=str))
    for w in report["warnings"]:
        typer.echo(f"warning: {w}", err=True)
    typer.echo(f"Seed complete with {len(report['warnings'])} warning(s).")


ADAPTERS = {
    "fema": ("fema", "fetch"), "usfa": ("usfa", "fetch"), "nemsis": ("nemsis", "fetch"), "bjs": ("bjs", "fetch"), "census-employment": ("census", "fetch_employment"),
    "census-finance": ("census", "fetch_finance"), "census-population": ("census", "fetch_population"), "qcew": ("qcew", "fetch"), "usaspending": ("usaspending", "fetch"),
    "fcc911": ("fcc911", "fetch"), "openalex": ("openalex", "fetch"),
}


@app.command()
def ingest(adapter: str = typer.Argument(..., help=" | ".join(ADAPTERS)),
           dry_run: bool = typer.Option(False, help="Fetch, validate and print the difference report without writing anything to the seeds folder or the database"),
           load: bool = typer.Option(True, help="Stage the new edition as 'validated' and queue it for review")) -> None:
    """Fetch one source, compare it with the last edition and stage it for review. Nothing becomes public here."""
    from importlib import import_module

    from atlas_ingestion.core import (
        SchemaDrift,
        Snapshot,
        compare_snapshots,
        latest_snapshot,
        load_snapshot,
        quarantine,
    )

    if adapter not in ADAPTERS:
        raise typer.BadParameter(f"unknown adapter; choose from {', '.join(ADAPTERS)}")
    module, fn = ADAPTERS[adapter]
    try:
        snap: Snapshot = getattr(import_module(f"atlas_ingestion.{module}"), fn)()
    except SchemaDrift as exc:
        path = quarantine(adapter, str(exc))
        typer.echo(f"The source layout changed: {exc}\nQuarantine note: {path}\nThe last approved edition stays in use.", err=True)
        raise typer.Exit(3) from exc
    typer.echo(json.dumps(compare_snapshots(latest_snapshot(snap.dataset), snap), indent=1))
    for n in snap.notes:
        typer.echo(f"note: {n}")
    if dry_run:
        typer.echo("Dry run: nothing was written.")
        return
    snap.retrieved_time = datetime.now(UTC).isoformat(timespec="seconds")
    path = snap.write()
    typer.echo(f"Snapshot written: {path.relative_to(REPO_ROOT)} ({len(snap.records)} observations)")
    if load and snap.records:
        try:
            with session_scope() as s:
                v = load_snapshot(s, snap, publish=False, snapshot_path=path)
                typer.echo("This edition is already loaded." if v is None else f"Staged as edition {v.id}. It is not public until an administrator approves it.")
        except SchemaDrift as exc:
            path.unlink()
            typer.echo(f"Validation failed: {exc}\nQuarantine note: {quarantine(snap.dataset, str(exc))}", err=True)
            raise typer.Exit(3) from exc
    elif load:
        typer.echo("This snapshot carries reference data. Run `atlas seed` to apply it.")


review_app = typer.Typer(help="Review queue for staged dataset editions")
app.add_typer(review_app, name="review")


@review_app.command("list")
def review_list() -> None:
    with session_scope() as s:
        for item in s.scalars(select(m.ReviewItem).order_by(m.ReviewItem.id)):
            typer.echo(f"{item.id}\t{item.state}\t{item.item_type}:{item.item_ref}\t{item.title}")


@review_app.command("approve")
def review_approve(item_id: int, notes: str = "") -> None:
    with session_scope() as s:
        editorial.decide_review(s, item_id, True, None, "administrator", notes or "approved from CLI")
    typer.echo("Approved and published.")


@review_app.command("reject")
def review_reject(item_id: int, notes: str = "") -> None:
    with session_scope() as s:
        editorial.decide_review(s, item_id, False, None, "administrator", notes or "rejected from CLI")
    typer.echo("Rejected; the version will never be public.")


@app.command("set-role")
def set_role(email: str, role: str) -> None:
    """Assign a role to an existing account."""
    if role not in ROLES or role == "public":
        raise typer.BadParameter(f"role must be one of {', '.join(r for r in ROLES if r != 'public')}")
    with session_scope() as s:
        user = s.scalar(select(m.UserProfile).where(m.UserProfile.email == email.lower()))
        if user is None:
            raise typer.BadParameter("no such user")
        user.role = role
        s.add(m.AuditLog(action="user.set_role", target=f"user:{user.id}", detail={"role": role, "via": "cli"}))
    typer.echo(f"{email} is now {role}")


@app.command()
def serve(host: str = "127.0.0.1", port: int = 8000, reload: bool = False) -> None:
    """Run the API server."""
    import uvicorn

    # The app writes its own structured request log (path only); uvicorn's access log would also record query strings.
    # Outlast the web server's idle connections, so it never reuses one that is being closed.
    uvicorn.run("atlas_api.main:app", host=host, port=port, reload=reload, access_log=False, timeout_keep_alive=75)


if __name__ == "__main__":
    app()
