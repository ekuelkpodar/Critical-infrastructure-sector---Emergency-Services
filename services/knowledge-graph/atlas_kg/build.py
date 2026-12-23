"""Build the knowledge graph from published reference content.

The graph is *derived*: it is rebuilt from the relational content on every seed, so a relationship never exists without a
record behind it. Only sectors, concepts, categories and editions become nodes; no node is a real facility, agency unit or
place. An edge is `sourced` when a cited document states it, `inferred` when it is an editorial cross-reference, and
`synthetic` when either end is fictional. No edge claims causation, and edges carry no numerical weight.
"""
from __future__ import annotations

import json
from datetime import date
from typing import Any

import networkx as nx
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from sector_core import models as m
from sector_core.registry import CONTENT_TYPES, ENTITY_TYPES, REL_TYPES, parse_related

SCHEMA_VERSION = "atlas-graph/1.0"
EDITORIAL = ("applied-insight-editorial", "applied-insight-synthetic")


def build_graph(session: Session) -> dict:
    session.execute(delete(m.KnowledgeGraphEdge))
    session.execute(delete(m.KnowledgeGraphNode))
    session.flush()
    nodes: dict[str, m.KnowledgeGraphNode] = {}
    edges: dict[tuple[str, str, str], m.KnowledgeGraphEdge] = {}
    dangling: list[str] = []
    withheld: set[str] = set()
    sources = {s.slug: s for s in session.scalars(select(m.Source))}
    primary = session.scalar(select(m.Sector).where(m.Sector.is_primary.is_(True)))
    pending: list[dict] = []

    def node(key: str, type_: str, label: str, summary: str | None, route: str | None, classification: str = "public_educational", review: str = "pending_editorial_review") -> None:
        nodes[key] = m.KnowledgeGraphNode(key=key, type=type_, label=label[:300], summary=summary, route=route, status="published", classification=classification,
                                          review_state=review, sector_id=primary.id if primary else None)

    def edge(src: str, dst: str, rel: str, evidence: str, *, confidence: str, rationale: str, kind: str, source_slug: str | None = None, scope: str | None = None,
             review: date | None = None, verification: str = "editorial", state: str = "pending_editorial_review") -> None:
        pending.append(dict(src=src, dst=dst, rel=rel, evidence=evidence, confidence=confidence, rationale=rationale, kind=kind, source_slug=source_slug, scope=scope,
                            review=review, verification=verification, state=state))

    for s in session.scalars(select(m.Sector)):
        node(f"sector:{s.slug}", "Sector", f"{s.name} Sector", s.description or f"One of the 16 U.S. critical infrastructure sectors. Lead agency: {s.srma}.",
             "/overview" if s.is_primary else f"/cross-sector?sector={s.slug}")
    used: set[str] = set()
    for ct in CONTENT_TYPES.values():
        for rec in session.scalars(select(ct.model)):
            key = f"{ct.prefix}:{rec.slug}"
            if rec.status != "published":
                withheld.add(key)
                continue
            node(key, ct.node_type_for(rec), rec.name, rec.summary, ct.route_for(rec), rec.classification, rec.review_state)
            first = next((x for x in rec.source_refs or [] if x not in EDITORIAL), None) or next(iter(rec.source_refs or []), None)
            for entry in rec.related or []:
                rel, target = parse_related(str(entry))
                edge(key, target, rel, f"Cross-reference recorded on the {ct.label.lower()} record “{rec.name}”.", confidence="medium", kind="inferred", source_slug=first, review=rec.last_verified,
                     rationale="Editorial judgment. The cited source describes the topic but may not state this link word for word.", scope="United States, general practice; local arrangements vary.", state=rec.review_state)
            if ct.table == "disciplines" and primary:
                edge(key, f"sector:{primary.slug}", "BELONGS_TO", f"CISA lists {rec.name.lower()} among the five disciplines of the sector.", confidence="high", kind="sourced", source_slug="cisa-ess",
                     rationale="Stated by the Sector Risk Management Agency.", scope="United States", verification="structural", review=rec.last_verified, state=rec.review_state)
            for slug in rec.source_refs or []:
                if slug in sources and slug not in EDITORIAL:
                    used.add(slug)
                    edge(key, f"source:{slug}", "EVIDENCED_BY", f"“{rec.name}” cites {sources[slug].name}.", confidence="high", kind="sourced", source_slug=slug, verification="structural",
                         rationale="The citation is recorded on the page.", review=rec.last_verified, state=rec.review_state)
            if ct.table == "organizations" and rec.parent_slug:
                edge(key, f"org:{rec.parent_slug}", "BELONGS_TO", "Parent organization recorded on the profile.", confidence="high", kind="sourced", source_slug=first, verification="structural",
                     rationale="Published organizational structure.", review=rec.last_verified, state=rec.review_state)
    for mem in session.scalars(select(m.DisciplineMembership)):
        edge(mem.member_key, f"discipline:{mem.discipline_slug}", "PARTICIPATES_IN", "The profile lists this discipline.", confidence="medium", kind="inferred", source_slug="cisa-ess-landscape",
             rationale="Membership is many-to-many. A record linked to two disciplines is still one record.", scope="Typical participation; it varies by community.", verification="structural")
    for ds in session.scalars(select(m.Dataset)):
        used.add(ds.source.slug)
        node(f"dataset:{ds.slug}", "DatasetEdition", ds.name, ds.description, f"/data?dataset={ds.slug}", "public_statistical")
        edge(f"dataset:{ds.slug}", f"source:{ds.source.slug}", "EVIDENCED_BY", "Dataset registry entry.", confidence="high", kind="sourced", source_slug=ds.source.slug, verification="structural",
             rationale="The dataset was retrieved from this publisher.")
    for slug in sorted(used):
        s = sources[slug]
        node(f"source:{slug}", "Evidence", s.name, f"{s.publisher or ''}. {s.notes or ''}".strip(), f"/data?source={slug}")
    for r in session.scalars(select(m.SectorRelationship).where(m.SectorRelationship.kind == "cross_sector", m.SectorRelationship.status == "published")):
        edge(r.from_key, r.to_key, r.rel_type, r.details.get("evidence") or r.description or "", confidence=r.confidence, kind=r.details.get("link_kind") or "inferred",
             source_slug=next(iter(r.source_refs or []), None), rationale=r.details.get("strength_rationale") or "", scope=(r.details.get("scope") or "")[:300], verification="editorial")

    session.add_all(nodes.values())
    session.flush()
    for p in pending:
        if p["src"] in withheld or p["dst"] in withheld:
            continue
        if p["src"] not in nodes or p["dst"] not in nodes:
            dangling.append(f"{p['src']} -{p['rel']}-> {p['dst']}")
            continue
        k = (p["src"], p["dst"], p["rel"])
        if k in edges or p["src"] == p["dst"]:
            continue
        fictional = "synthetic" in (nodes[p["src"]].classification, nodes[p["dst"]].classification)
        src = sources.get(p["source_slug"] or "")
        edges[k] = m.KnowledgeGraphEdge(
            source_key=p["src"], target_key=p["dst"], rel_type=p["rel"], source_slug=p["source_slug"], citation_url=(src.url or None) if src else None, evidence=p["evidence"],
            confidence=p["confidence"], confidence_rationale=p["rationale"], link_kind="synthetic" if fictional else p["kind"], scope=p["scope"], review_date=p["review"],
            verification_status=p["verification"], status="published", classification="synthetic" if fictional else "public_educational", review_state=p["state"])
    session.add_all(edges.values())
    session.flush()
    return {"nodes": len(nodes), "edges": len(edges), "dangling": dangling}


# ------------------------------------------------------------------------------------------- export and import
class GraphFormatError(ValueError):
    pass


def edge_id(source: str, rel: str, target: str) -> str:
    """Stable identifier: database ids change on every rebuild, this does not."""
    return f"{source}|{rel}|{target}"


def export_graph(nodes: list[m.KnowledgeGraphNode], edges: list[m.KnowledgeGraphEdge]) -> dict[str, Any]:
    return {
        "schema_version": SCHEMA_VERSION, "title": "Emergency Services Intelligence Atlas: public knowledge graph", "publisher": "Applied Insight",
        "notice": "Concepts and categories only. No facilities, agencies' units, people or places. A link never implies cause.",
        "nodes": [{"key": n.key, "type": n.type, "label": n.label, "summary": n.summary, "classification": n.classification, "aliases": [n.key.split(":", 1)[1]]} for n in sorted(nodes, key=lambda n: n.key)],
        "edges": [{"id": edge_id(e.source_key, e.rel_type, e.target_key), "source": e.source_key, "target": e.target_key, "type": e.rel_type, "evidence_id": e.source_slug,
                   "citation_url": e.citation_url, "evidence": e.evidence, "scope": e.scope, "link_kind": e.link_kind, "confidence": e.confidence, "confidence_rationale": e.confidence_rationale,
                   "valid_from": e.valid_from.isoformat() if e.valid_from else None, "valid_to": e.valid_to.isoformat() if e.valid_to else None,
                   "review_state": e.review_state, "review_date": e.review_date.isoformat() if e.review_date else None, "classification": e.classification}
                  for e in sorted(edges, key=lambda e: (e.source_key, e.rel_type, e.target_key))],
    }


def validate_export(doc: dict[str, Any]) -> dict[str, int]:
    """Check an export before anything reads it back. Used by the round-trip test."""
    if doc.get("schema_version") != SCHEMA_VERSION:
        raise GraphFormatError(f"unsupported schema version {doc.get('schema_version')!r}")
    keys = [n["key"] for n in doc["nodes"]]
    if len(keys) != len(set(keys)):
        raise GraphFormatError("duplicate node keys")
    known = set(keys)
    for n in doc["nodes"]:
        if n["type"] not in ENTITY_TYPES:
            raise GraphFormatError(f"unknown node type {n['type']}")
    for e in doc["edges"]:
        if e["source"] not in known or e["target"] not in known:
            raise GraphFormatError(f"orphan edge {e['id']}")
        if e["type"] not in REL_TYPES or e["link_kind"] not in ("sourced", "inferred", "synthetic"):
            raise GraphFormatError(f"unknown edge type on {e['id']}")
        if e["id"] != edge_id(e["source"], e["type"], e["target"]):
            raise GraphFormatError(f"edge id does not match its ends: {e['id']}")
    return {"nodes": len(doc["nodes"]), "edges": len(doc["edges"])}


def to_networkx(doc: dict[str, Any]) -> nx.MultiDiGraph:
    """Adapter for network tools. It reads only a validated export and is exercised with synthetic graphs in the tests.

    A connection to an external Network Dynamics Engine is planned and has not been built.
    """
    validate_export(doc)
    g = nx.MultiDiGraph(schema_version=doc["schema_version"])
    for n in doc["nodes"]:
        g.add_node(n["key"], type=n["type"], label=n["label"], summary=n.get("summary"), classification=n["classification"], aliases=n.get("aliases") or [])
    for e in doc["edges"]:
        g.add_edge(e["source"], e["target"], key=e["type"], **{k: v for k, v in e.items() if k not in ("source", "target", "type")})
    return g


def from_networkx(g: nx.MultiDiGraph, like: dict[str, Any]) -> dict[str, Any]:
    doc = {k: like[k] for k in ("schema_version", "title", "publisher", "notice")}
    doc["nodes"] = [{"key": k, "type": d["type"], "label": d["label"], "summary": d["summary"], "classification": d["classification"], "aliases": d["aliases"]} for k, d in sorted(g.nodes(data=True))]
    doc["edges"] = [{"id": d["id"], "source": a, "target": b, "type": rel} | {k: v for k, v in d.items() if k != "id"} for a, b, rel, d in sorted(g.edges(keys=True, data=True), key=lambda t: (t[0], t[2], t[1]))]
    json.dumps(doc)   # must stay plain JSON
    return doc
