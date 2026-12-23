"""The five worked examples shown on the statistics and definitions pages. Every number is computed here, not typed in."""
from __future__ import annotations

from typing import Any

from .arithmetic import (
    change_with_coverage,
    cost_per_transaction,
    distinct_declarations,
    per_capita,
    pooled_ratio,
)


def worked_examples() -> list[dict[str, Any]]:
    rate = per_capita(2400, 120_000, event_period="2025", population_period="2025", event_geography="Example County", population_geography="Example County")
    pooled = pooled_ratio([(90, 100), (5, 10)])
    dec = distinct_declarations([{"femaDeclarationString": "DR-0001-XX", "designatedArea": a} for a in ("County A", "County B", "County C")])
    cov = change_with_coverage(100, 130, 10, 15)
    cost = cost_per_transaction(600_000, 12_000, included=["Salaries", "Supplies", "Vehicle operation"], fiscal_period="Fiscal year 2025", overhead="10 percent of shared administration")
    return [
        {"key": "rate", "title": "Turn a count into a rate", "question": "2,400 reported events in an area with 120,000 residents. What is the rate?",
         "steps": ["Check that both numbers cover the same area and the same year.", "2,400 ÷ 120,000 = 0.02", "0.02 × 1,000 = 20"], "answer": f"{rate['value']:g} reported events per 1,000 residents", "caution": rate["caveat"], "result": rate},
        {"key": "pooled", "title": "Combine two percentages", "question": "One group completes 90 of 100. Another completes 5 of 10. What is the combined share?",
         "steps": ["Add the completed counts: 90 + 5 = 95", "Add the totals: 100 + 10 = 110", "95 ÷ 110 = 86.36%"], "answer": f"{pooled['percent']}%",
         "caution": f"Averaging 90% and 50% gives {pooled['unweighted_mean_percent']:g}%, which lets the group of 10 count as much as the group of 100.", "result": pooled},
        {"key": "declarations", "title": "Count declarations, not rows", "question": "A file lists three county rows for one declaration. How many disasters were declared?",
         "steps": ["Group the rows by the declaration key.", "One key appears three times.", "Report one declaration and three area associations."],
         "answer": f"{dec['declarations']} declaration and {dec['geographic_associations']} area associations", "caution": "Adding rows would report three disasters.", "result": dec},
        {"key": "coverage", "title": "Check who reported", "question": "Reports rose from 100 to 130 while the reporting agencies rose from 10 to 15. Did demand grow by 30%?",
         "steps": ["Reported change: 30%", "Reports per agency: 100 ÷ 10 = 10, then 130 ÷ 15 = 8.67", "Coverage changed, so the 30% cannot be read as demand."], "answer": "Not established", "caution": cov["message"], "result": cov},
        {"key": "cost", "title": "Read an average cost", "question": "$600,000 of included costs over 12,000 completed transactions. What does one cost?",
         "steps": ["List what the total includes and leaves out.", "$600,000 ÷ 12,000 = $50"], "answer": f"${cost['value']:g} per completed transaction",
         "caution": f"{cost['caveat']} Included: {', '.join(cost['included_costs']).lower()}. {cost['fiscal_period']}. Overhead: {cost['overhead_allocation']}.", "result": cost},
    ]
