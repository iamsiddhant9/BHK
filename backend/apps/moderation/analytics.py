from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timedelta

from django.db.models import Avg, Count, Q, Sum
from django.db.models.functions import TruncDate
from django.utils import timezone

from apps.accounts.models import User
from apps.ai_hunter.models import AISearchQuery
from apps.compatibility.models import LifestylePreference
from apps.flatmates.models import FlatmateInterest, FlatmateMatch
from apps.groups.models import FlatGroup, FlatGroupMember
from apps.messaging.models import Message
from apps.properties.models import Locality, Property, PropertyEnquiry

from .models import ListingVerification, PageVisitEvent, Report


def _normalize_page_label(path: str, page_name: str) -> str:
    """Group dynamic detail routes cleanly while keeping readable page labels."""
    clean_name = (page_name or "").strip()
    if clean_name:
        return clean_name
    if path.startswith("/flats/") and len(path) > len("/flats/"):
        return "Property Detail"
    mapping = {
        "/": "Home",
        "/flats": "Flats Discovery",
        "/matches": "Flatmate Matches",
        "/chats": "Chats & Groups",
        "/owner": "Owner Studio",
        "/admin": "Admin Console",
        "/profile": "Profile & Habits",
        "/auth": "Auth / Onboarding",
    }
    return mapping.get(path.rstrip("/") or "/", path or "Unknown")


def _build_day_buckets(days: int) -> tuple[datetime, list[str]]:
    today = timezone.localdate()
    start_date = today - timedelta(days=days - 1)
    start_dt = timezone.make_aware(
        datetime.combine(start_date, datetime.min.time()),
        timezone.get_current_timezone(),
    )
    labels = [(start_date + timedelta(days=offset)).isoformat() for offset in range(days)]
    return start_dt, labels


def _bucket_queryset_by_date(qs, field: str, buckets: dict[str, int]) -> None:
    tz = timezone.get_current_timezone()
    rows = (
        qs.annotate(day=TruncDate(field, tzinfo=tz))
        .values("day")
        .annotate(total=Count("id"))
    )
    for row in rows:
        day = row.get("day")
        if day is None:
            continue
        key = day.isoformat()
        if key in buckets:
            buckets[key] = int(row["total"] or 0)


def _build_trends(days: int) -> list[dict]:
    start_dt, labels = _build_day_buckets(days)
    metrics: dict[str, dict[str, int]] = {
        name: {label: 0 for label in labels}
        for name in ("signups", "page_views", "dwell_seconds", "listings", "enquiries", "ai_searches", "matches", "messages")
    }

    _bucket_queryset_by_date(User.objects.filter(created_at__gte=start_dt), "created_at", metrics["signups"])
    _bucket_queryset_by_date(Property.objects.filter(created_at__gte=start_dt), "created_at", metrics["listings"])
    _bucket_queryset_by_date(
        PropertyEnquiry.objects.filter(created_at__gte=start_dt), "created_at", metrics["enquiries"]
    )
    _bucket_queryset_by_date(
        AISearchQuery.objects.filter(created_at__gte=start_dt), "created_at", metrics["ai_searches"]
    )
    _bucket_queryset_by_date(
        FlatmateMatch.objects.filter(created_at__gte=start_dt), "created_at", metrics["matches"]
    )
    _bucket_queryset_by_date(Message.objects.filter(created_at__gte=start_dt), "created_at", metrics["messages"])

    tz = timezone.get_current_timezone()
    visit_rows = (
        PageVisitEvent.objects.filter(entered_at__gte=start_dt)
        .annotate(day=TruncDate("entered_at", tzinfo=tz))
        .values("day")
        .annotate(views=Count("id"), total_duration=Sum("duration_seconds"))
    )
    for row in visit_rows:
        day = row.get("day")
        if day is None:
            continue
        key = day.isoformat()
        if key in metrics["page_views"]:
            metrics["page_views"][key] = int(row["views"] or 0)
            metrics["dwell_seconds"][key] = int(row["total_duration"] or 0)

    series = []
    for label in labels:
        pv = metrics["page_views"][label]
        total_sec = metrics["dwell_seconds"][label]
        series.append(
            {
                "date": label,
                "signups": metrics["signups"][label],
                "page_views": pv,
                "avg_stay_seconds": round(total_sec / pv) if pv else 0,
                "listings": metrics["listings"][label],
                "enquiries": metrics["enquiries"][label],
                "ai_searches": metrics["ai_searches"][label],
                "matches": metrics["matches"][label],
                "messages": metrics["messages"][label],
            }
        )
    return series


def _build_page_stats(visits: list[PageVisitEvent], live_cutoff) -> list[dict]:
    grouped: dict[str, dict] = {}
    for visit in visits:
        label = _normalize_page_label(visit.path, visit.page_name)
        entry = grouped.setdefault(
            label,
            {
                "page_name": label,
                "sample_path": visit.path,
                "visits": 0,
                "users": set(),
                "sessions": set(),
                "durations": [],
                "bounces": 0,
                "active_now": 0,
            },
        )
        entry["visits"] += 1
        if visit.user_id:
            entry["users"].add(str(visit.user_id))
        entry["sessions"].add(visit.session_id)
        dur = int(visit.duration_seconds or 0)
        entry["durations"].append(dur)
        if dur < 10:
            entry["bounces"] += 1
        if visit.last_heartbeat_at >= live_cutoff and visit.exited_at is None:
            entry["active_now"] += 1

    results = []
    for item in grouped.values():
        total_sec = sum(item["durations"])
        count = item["visits"]
        results.append(
            {
                "page_name": item["page_name"],
                "sample_path": item["sample_path"],
                "visits": count,
                "unique_users": len(item["users"]),
                "unique_sessions": len(item["sessions"]),
                "total_seconds": total_sec,
                "avg_seconds": round(total_sec / count) if count else 0,
                "max_seconds": max(item["durations"], default=0),
                "bounce_rate_pct": round((item["bounces"] / count) * 100, 1) if count else 0.0,
                "active_now": item["active_now"],
            }
        )
    results.sort(key=lambda r: (r["total_seconds"], r["visits"]), reverse=True)
    return results


def _build_user_journeys(visits: list[PageVisitEvent], live_cutoff) -> list[dict]:
    grouped: dict[str, dict] = {}
    for visit in visits:
        visitor_key = str(visit.user_id) if visit.user_id else f"anon:{visit.session_id}"
        if visitor_key not in grouped:
            user = visit.user
            profile = getattr(user, "profile", None) if user else None
            grouped[visitor_key] = {
                "visitor_key": visitor_key,
                "user_id": str(user.id) if user else None,
                "email": user.email if user else f"Guest ({visit.session_id[:8]})",
                "full_name": (profile.full_name if profile and profile.full_name else (user.email.split("@")[0] if user else "Anonymous Visitor")),
                "role": user.role if user else "guest",
                "is_active": user.is_active if user else True,
                "total_visits": 0,
                "total_stay_seconds": 0,
                "last_seen_at": visit.last_heartbeat_at,
                "last_page": _normalize_page_label(visit.path, visit.page_name),
                "last_path": visit.path,
                "device_type": visit.device_type,
                "is_live_now": visit.last_heartbeat_at >= live_cutoff and visit.exited_at is None,
                "pages": defaultdict(lambda: {"visits": 0, "total_seconds": 0, "path": ""}),
                "recent_steps": [],
            }

        bucket = grouped[visitor_key]
        label = _normalize_page_label(visit.path, visit.page_name)
        dur = int(visit.duration_seconds or 0)
        bucket["total_visits"] += 1
        bucket["total_stay_seconds"] += dur
        if visit.last_heartbeat_at > bucket["last_seen_at"]:
            bucket["last_seen_at"] = visit.last_heartbeat_at
            bucket["last_page"] = label
            bucket["last_path"] = visit.path
            bucket["device_type"] = visit.device_type
        if visit.last_heartbeat_at >= live_cutoff and visit.exited_at is None:
            bucket["is_live_now"] = True

        page_row = bucket["pages"][label]
        page_row["visits"] += 1
        page_row["total_seconds"] += dur
        page_row["path"] = visit.path

        if len(bucket["recent_steps"]) < 10:
            bucket["recent_steps"].append(
                {
                    "id": str(visit.id),
                    "path": visit.path,
                    "page_name": label,
                    "referrer_path": visit.referrer_path,
                    "duration_seconds": dur,
                    "device_type": visit.device_type,
                    "entered_at": visit.entered_at.isoformat(),
                    "last_heartbeat_at": visit.last_heartbeat_at.isoformat(),
                    "is_live": visit.last_heartbeat_at >= live_cutoff and visit.exited_at is None,
                }
            )

    journeys = []
    for entry in grouped.values():
        pages_list = [
            {
                "page_name": pname,
                "path": pdata["path"],
                "visits": pdata["visits"],
                "total_seconds": pdata["total_seconds"],
                "avg_seconds": round(pdata["total_seconds"] / pdata["visits"]) if pdata["visits"] else 0,
            }
            for pname, pdata in entry["pages"].items()
        ]
        pages_list.sort(key=lambda p: (p["total_seconds"], p["visits"]), reverse=True)
        total_visits = entry["total_visits"]
        total_sec = entry["total_stay_seconds"]
        journeys.append(
            {
                "visitor_key": entry["visitor_key"],
                "user_id": entry["user_id"],
                "email": entry["email"],
                "full_name": entry["full_name"],
                "role": entry["role"],
                "is_active": entry["is_active"],
                "is_live_now": entry["is_live_now"],
                "total_visits": total_visits,
                "total_stay_seconds": total_sec,
                "avg_stay_seconds": round(total_sec / total_visits) if total_visits else 0,
                "top_page": pages_list[0]["page_name"] if pages_list else "—",
                "last_page": entry["last_page"],
                "last_path": entry["last_path"],
                "device_type": entry["device_type"],
                "last_seen_at": entry["last_seen_at"].isoformat(),
                "pages_breakdown": pages_list,
                "recent_steps": entry["recent_steps"],
            }
        )

    journeys.sort(key=lambda j: (j["is_live_now"], j["total_stay_seconds"], j["total_visits"]), reverse=True)
    return journeys[:60]


def _build_funnel() -> list[dict]:
    total_users = User.objects.count()
    habit_users = LifestylePreference.objects.values("user_id").distinct().count()

    explored_ids = set(
        PageVisitEvent.objects.filter(user__isnull=False, path__startswith="/flats").values_list("user_id", flat=True)
    ) | set(AISearchQuery.objects.filter(user__isnull=False).values_list("user_id", flat=True))

    engaged_ids = set(PropertyEnquiry.objects.values_list("seeker_id", flat=True)) | set(
        FlatmateInterest.objects.exclude(status=FlatmateInterest.Status.PASSED).values_list("from_user_id", flat=True)
    )

    matched_ids = (
        set(FlatmateMatch.objects.filter(is_active=True).values_list("user_a_id", flat=True))
        | set(FlatmateMatch.objects.filter(is_active=True).values_list("user_b_id", flat=True))
        | set(
            FlatGroupMember.objects.filter(status=FlatGroupMember.Status.ACTIVE).values_list("user_id", flat=True)
        )
    )
    chatted_ids = set(Message.objects.values_list("sender_id", flat=True))

    stages = [
        ("Registered Accounts", total_users),
        ("Habit Profile Set", habit_users),
        ("Browsed Flats / AI Search", len(explored_ids)),
        ("Enquired or Liked Match", len(engaged_ids)),
        ("Matched or In Group", len(matched_ids)),
        ("Sent Messages", len(chatted_ids)),
    ]
    denom = max(total_users, 1)
    return [
        {
            "stage": label,
            "count": count,
            "pct_of_users": round((count / denom) * 100, 1),
        }
        for label, count in stages
    ]


def _build_locality_insights(visits: list[PageVisitEvent]) -> list[dict]:
    prop_to_loc = dict(Property.objects.values_list("id", "locality_id"))
    loc_views: dict[int, int] = defaultdict(int)
    for visit in visits:
        if visit.path.startswith("/flats/"):
            maybe_id = visit.path.split("/flats/", 1)[1].split("/", 1)[0]
            for pid, loc_id in prop_to_loc.items():
                if str(pid) == maybe_id:
                    loc_views[loc_id] += 1
                    break

    ai_queries = list(AISearchQuery.objects.values_list("extracted_criteria", "raw_query"))
    localities = list(
        Locality.objects.annotate(
            active_listings=Count("properties", filter=Q(properties__availability_status=Property.AvailabilityStatus.ACTIVE)),
            verified_listings=Count(
                "properties",
                filter=Q(properties__availability_status=Property.AvailabilityStatus.ACTIVE, properties__is_verified=True),
            ),
            avg_rent=Avg("properties__monthly_rent", filter=Q(properties__availability_status=Property.AvailabilityStatus.ACTIVE)),
            enquiries=Count("properties__enquiries"),
        ).order_by("name")
    )

    rows = []
    for loc in localities:
        ai_hits = 0
        slug_lower = loc.slug.lower()
        name_lower = loc.name.lower()
        for criteria, raw_q in ai_queries:
            locs = [str(item).lower() for item in (criteria or {}).get("localities", [])]
            if slug_lower in locs or name_lower in locs or name_lower in (raw_q or "").lower():
                ai_hits += 1

        views = loc_views[loc.id]
        demand_score = loc.enquiries * 3 + ai_hits * 2 + views
        active = loc.active_listings
        ratio = round(demand_score / active, 2) if active else float(demand_score)

        if demand_score > 0 and active <= 1:
            market_status = "Undersupplied"
        elif active > 0 and demand_score == 0:
            market_status = "Needs Demand"
        else:
            market_status = "Balanced"

        rows.append(
            {
                "id": loc.id,
                "name": loc.name,
                "slug": loc.slug,
                "active_listings": active,
                "verified_listings": loc.verified_listings,
                "avg_rent": round(loc.avg_rent or 0),
                "enquiries": loc.enquiries,
                "ai_searches": ai_hits,
                "page_views": views,
                "demand_supply_ratio": ratio,
                "market_status": market_status,
            }
        )

    rows.sort(key=lambda r: (r["enquiries"] + r["ai_searches"] + r["page_views"], r["active_listings"]), reverse=True)
    return rows


def _build_ai_insights(avg_market_rent: float) -> dict:
    queries = list(AISearchQuery.objects.select_related("user").order_by("-created_at")[:100])
    total = len(queries)
    llm_count = sum(1 for q in queries if not q.used_fallback)
    zero_results = sum(1 for q in queries if q.result_count == 0)
    budgets = [
        int(q.extracted_criteria["max_rent"])
        for q in queries
        if isinstance(q.extracted_criteria, dict) and q.extracted_criteria.get("max_rent")
    ]
    loc_counts: dict[str, int] = defaultdict(int)
    for q in queries:
        for loc in (q.extracted_criteria or {}).get("localities", []):
            loc_counts[str(loc)] += 1

    top_locs = [
        {"locality": loc, "count": cnt}
        for loc, cnt in sorted(loc_counts.items(), key=lambda x: x[1], reverse=True)[:5]
    ]

    return {
        "total_queries": AISearchQuery.objects.count(),
        "gemini_live_pct": round((llm_count / total) * 100, 1) if total else 0.0,
        "zero_result_pct": round((zero_results / total) * 100, 1) if total else 0.0,
        "avg_requested_budget": round(sum(budgets) / len(budgets)) if budgets else 0,
        "avg_market_rent": round(avg_market_rent),
        "top_localities": top_locs,
        "recent_queries": [
            {
                "id": str(q.id),
                "user_email": q.user.email if q.user else "Guest",
                "raw_query": q.raw_query,
                "result_count": q.result_count,
                "used_fallback": q.used_fallback,
                "created_at": q.created_at.isoformat(),
            }
            for q in queries[:10]
        ],
    }


def _build_swot(
    summary: dict,
    page_stats: list[dict],
    funnel: list[dict],
    locality_insights: list[dict],
    ai_insights: dict,
) -> dict:
    strengths: list[dict] = []
    weaknesses: list[dict] = []
    opportunities: list[dict] = []
    risks: list[dict] = []

    total_users = max(summary["total_users"], 1)
    active_props = summary["active_properties"]
    verified_pct = round((summary["verified_properties"] / active_props) * 100, 1) if active_props else 0.0
    habit_pct = round((summary["users_with_habits"] / total_users) * 100, 1)

    if verified_pct >= 60:
        strengths.append(
            {
                "title": "High Trust Verification Coverage",
                "metric": f"{verified_pct}% listings verified",
                "impact": "high",
                "detail": f"{summary['verified_properties']} of {active_props} active flats carry verification badges.",
                "action": "Highlight verified inventory badges on landing cards to boost visitor-to-enquiry conversion.",
            }
        )
    else:
        weaknesses.append(
            {
                "title": "Low Property Verification Rate",
                "metric": f"{verified_pct}% verified ({summary['pending_verifications']} pending)",
                "impact": "high",
                "detail": "Seekers hesitate on unverified flats; pending owner docs are waiting in moderation.",
                "action": "Approve pending verifications and prompt owners to attach society NOCs during onboarding.",
            }
        )

    if habit_pct >= 50:
        strengths.append(
            {
                "title": "Strong Habit Compatibility Adoption",
                "metric": f"{habit_pct}% habit completion",
                "impact": "high",
                "detail": f"{summary['users_with_habits']} users completed lifestyle preferences powering flatmate scores.",
                "action": "Promote top compatible flatmate pairs in weekly re-engagement alerts.",
            }
        )
    else:
        weaknesses.append(
            {
                "title": "Habit Onboarding Drop-off",
                "metric": f"Only {habit_pct}% set habits",
                "impact": "high",
                "detail": "Users without habit data get poor flatmate recommendations and churn before matching.",
                "action": "Prompt habit completion immediately after first signup or on the Matches tab.",
            }
        )

    if summary["avg_session_seconds"] >= 60:
        strengths.append(
            {
                "title": "Deep Page Engagement & Stickiness",
                "metric": f"{summary['avg_session_seconds']}s avg stay",
                "impact": "medium",
                "detail": f"Visitors stay an average of {summary['avg_session_seconds']} seconds across {summary['total_page_views']} tracked visits.",
                "action": "Analyze top dwell pages to place high-intent enquiry CTAs there.",
            }
        )
    elif summary["total_page_views"] > 0:
        weaknesses.append(
            {
                "title": "Short Page Dwell Duration",
                "metric": f"{summary['avg_session_seconds']}s avg stay",
                "impact": "medium",
                "detail": "Short sessions suggest visitors are scanning and exiting before viewing full property details.",
                "action": "Surface interactive rent-split previews and verified flatmate cards higher above the fold.",
            }
        )

    if ai_insights["total_queries"] > 0 and ai_insights["gemini_live_pct"] >= 60:
        strengths.append(
            {
                "title": "Healthy AI Flat Hunter Usage",
                "metric": f"{ai_insights['total_queries']} searches ({ai_insights['gemini_live_pct']}% Gemini)",
                "impact": "medium",
                "detail": "Seekers actively use natural-language AI search to discover matching homes.",
                "action": "Save common AI query patterns as one-tap quick filters on Home.",
            }
        )
    if ai_insights["zero_result_pct"] >= 20:
        weaknesses.append(
            {
                "title": "AI Searches Returning Zero Matches",
                "metric": f"{ai_insights['zero_result_pct']}% empty results",
                "impact": "high",
                "detail": "Seekers ask for budgets or localities with too few matching active flats.",
                "action": "Recruit owners in the top demanded localities shown in Locality Intelligence.",
            }
        )

    if ai_insights["avg_requested_budget"] and ai_insights["avg_market_rent"]:
        gap = ai_insights["avg_market_rent"] - ai_insights["avg_requested_budget"]
        if gap > 3000:
            weaknesses.append(
                {
                    "title": "Budget vs. Inventory Price Mismatch",
                    "metric": f"Ask INR {ai_insights['avg_requested_budget']:,} vs Avg INR {ai_insights['avg_market_rent']:,}",
                    "impact": "medium",
                    "detail": "Listed rents average higher than what AI Flat Hunter seekers look for.",
                    "action": "Emphasize per-bed shared flatmate rent splits on 2BHK/3BHK listings.",
                }
            )

    undersupplied = [loc for loc in locality_insights if loc["market_status"] == "Undersupplied"]
    if undersupplied:
        names = ", ".join(loc["name"] for loc in undersupplied[:3])
        opportunities.append(
            {
                "title": "Undersupplied High-Demand Localities",
                "metric": f"{len(undersupplied)} hotspots ({names})",
                "impact": "high",
                "detail": f"Demand outstrips active flat inventory in {names}.",
                "action": "Run targeted owner acquisition campaigns in those nodes.",
            }
        )

    high_bounce_pages = [p for p in page_stats if p["visits"] >= 3 and p["bounce_rate_pct"] >= 45]
    if high_bounce_pages:
        top_hb = high_bounce_pages[0]
        weaknesses.append(
            {
                "title": f"High Quick-Exit Rate on {top_hb['page_name']}",
                "metric": f"{top_hb['bounce_rate_pct']}% left <10s",
                "impact": "medium",
                "detail": f"Nearly half of visits to {top_hb['sample_path']} exited within 10 seconds.",
                "action": "Review above-the-fold clarity, load speed, and auth gates on this route.",
            }
        )

    if summary["expired_properties"] > 0 or summary["open_reports"] > 0:
        risks.append(
            {
                "title": "Listing Freshness & Trust Queue Backlog",
                "metric": f"{summary['expired_properties']} expired · {summary['open_reports']} open reports",
                "impact": "high" if summary["open_reports"] > 0 else "medium",
                "detail": "Expired or flagged listings erode seeker trust if left unresolved.",
                "action": "Clear open reports in Moderation and reconfirm or archive expired inventory.",
            }
        )

    if summary["total_enquiries"] > 0:
        pending_enq = PropertyEnquiry.objects.filter(status=PropertyEnquiry.Status.PENDING).count()
        pending_pct = round((pending_enq / summary["total_enquiries"]) * 100, 1)
        if pending_pct >= 50:
            risks.append(
                {
                    "title": "Slow Owner Enquiry Response Rate",
                    "metric": f"{pending_pct}% enquiries still pending",
                    "impact": "high",
                    "detail": f"{pending_enq} of {summary['total_enquiries']} seeker enquiries await owner reply.",
                    "action": "Follow up with unresponsive owners or surface fast-responding landlords first.",
                }
            )

    if not opportunities:
        opportunities.append(
            {
                "title": "Group-First Co-Living Conversion",
                "metric": f"{summary['total_groups']} active groups",
                "impact": "medium",
                "detail": "Matched seekers forming groups convert 2BHK/3BHK properties faster.",
                "action": "Prompt matched pairs to create a Flat Group and invite a 3rd flatmate.",
            }
        )

    if not risks:
        risks.append(
            {
                "title": "Cold-Start & Traffic Continuity",
                "metric": f"{summary['active_now_count']} active now",
                "impact": "medium",
                "detail": "Keep monitoring live page stay durations and report queues daily.",
                "action": "Schedule weekly freshness audits and automated owner verification checks.",
            }
        )

    if not strengths:
        strengths.append(
            {
                "title": "Full-Stack Discovery & Telemetry Live",
                "metric": f"{summary['active_properties']} active listings",
                "impact": "medium",
                "detail": "Real-time page dwell telemetry, verified listings, and AI search are actively tracking user behavior.",
                "action": "Drive initial seeker traffic and monitor conversion funnel bottlenecks.",
            }
        )

    return {
        "strengths": strengths,
        "weaknesses": weaknesses,
        "opportunities": opportunities,
        "risks": risks,
    }


def build_admin_overview(days: int = 14) -> dict:
    """Build complete platform metrics, dwell telemetry, user journeys, and SWOT diagnostics."""
    days = max(3, min(days, 90))
    now = timezone.now()
    live_cutoff = now - timedelta(minutes=3)
    window_start, _ = _build_day_buckets(days)

    visits = list(
        PageVisitEvent.objects.filter(entered_at__gte=window_start)
        .select_related("user", "user__profile")
        .order_by("-last_heartbeat_at")[:1500]
    )

    active_props_qs = Property.objects.filter(availability_status=Property.AvailabilityStatus.ACTIVE)
    avg_rent = active_props_qs.aggregate(avg=Avg("monthly_rent"))["avg"] or 0
    total_pv = len(visits)
    total_stay = sum(int(v.duration_seconds or 0) for v in visits)

    active_visitors_now = [
        {
            "visit_id": str(v.id),
            "user_id": str(v.user_id) if v.user_id else None,
            "email": v.user.email if v.user else f"Guest ({v.session_id[:8]})",
            "full_name": (
                v.user.profile.full_name
                if v.user and getattr(v.user, "profile", None) and v.user.profile.full_name
                else (v.user.email.split("@")[0] if v.user else "Anonymous Visitor")
            ),
            "role": v.user.role if v.user else "guest",
            "path": v.path,
            "page_name": _normalize_page_label(v.path, v.page_name),
            "duration_seconds": int(v.duration_seconds or 0),
            "device_type": v.device_type,
            "last_heartbeat_at": v.last_heartbeat_at.isoformat(),
        }
        for v in visits
        if v.last_heartbeat_at >= live_cutoff and v.exited_at is None
    ][:25]

    all_time_keys = {
        f"u:{uid}" if uid else f"g:{sid}"
        for uid, sid in PageVisitEvent.objects.values_list("user_id", "session_id").distinct()
    }
    all_time_visitors = len(all_time_keys)
    all_time_page_views = PageVisitEvent.objects.count()

    page_stats = _build_page_stats(visits, live_cutoff)
    user_journeys = _build_user_journeys(visits, live_cutoff)
    unique_visitors = len(user_journeys)
    signed_in_visitors = sum(1 for j in user_journeys if j["role"] != "guest")
    guest_visitors = max(unique_visitors - signed_in_visitors, 0)

    summary = {
        "total_users": User.objects.count(),
        "signed_in_accounts": User.objects.filter(last_login__isnull=False).count(),
        "seekers_count": User.objects.filter(role=User.Role.SEEKER).count(),
        "owners_count": User.objects.filter(role=User.Role.OWNER).count(),
        "admins_count": User.objects.filter(role=User.Role.ADMIN).count(),
        "active_users": User.objects.filter(is_active=True).count(),
        "verified_phone_users": User.objects.filter(phone_verified=True).count(),
        "users_with_habits": LifestylePreference.objects.values("user_id").distinct().count(),
        "active_properties": active_props_qs.count(),
        "expired_properties": Property.objects.filter(
            availability_status=Property.AvailabilityStatus.EXPIRED
        ).count(),
        "removed_properties": Property.objects.filter(
            availability_status=Property.AvailabilityStatus.REMOVED
        ).count(),
        "verified_properties": active_props_qs.filter(is_verified=True).count(),
        "pending_verifications": ListingVerification.objects.filter(
            status=ListingVerification.Status.PENDING
        ).count(),
        "open_reports": Report.objects.filter(status=Report.Status.OPEN).count(),
        "total_enquiries": PropertyEnquiry.objects.count(),
        "active_matches": FlatmateMatch.objects.filter(is_active=True).count(),
        "total_groups": FlatGroup.objects.count(),
        "total_messages": Message.objects.count(),
        "total_ai_searches": AISearchQuery.objects.count(),
        "total_page_views": total_pv,
        "all_time_page_views": all_time_page_views,
        "unique_visitors": unique_visitors,
        "signed_in_visitors": signed_in_visitors,
        "guest_visitors": guest_visitors,
        "all_time_visitors": all_time_visitors,
        "avg_session_seconds": round(total_stay / total_pv) if total_pv else 0,
        "active_now_count": len(active_visitors_now),
    }

    funnel = _build_funnel()
    locality_insights = _build_locality_insights(visits)
    ai_insights = _build_ai_insights(avg_rent)
    trends = _build_trends(days)
    swot = _build_swot(summary, page_stats, funnel, locality_insights, ai_insights)

    recent_visits = [
        {
            "id": str(v.id),
            "user_id": str(v.user_id) if v.user_id else None,
            "user_email": v.user.email if v.user else f"Guest ({v.session_id[:8]})",
            "user_role": v.user.role if v.user else "guest",
            "path": v.path,
            "page_name": _normalize_page_label(v.path, v.page_name),
            "referrer_path": v.referrer_path,
            "device_type": v.device_type,
            "duration_seconds": int(v.duration_seconds or 0),
            "entered_at": v.entered_at.isoformat(),
            "last_heartbeat_at": v.last_heartbeat_at.isoformat(),
            "is_live": v.last_heartbeat_at >= live_cutoff and v.exited_at is None,
        }
        for v in visits[:60]
    ]

    return {
        "window_days": days,
        "generated_at": now.isoformat(),
        "summary": summary,
        "active_visitors_now": active_visitors_now,
        "trends": trends,
        "page_stats": page_stats,
        "user_journeys": user_journeys,
        "recent_visits": recent_visits,
        "funnel": funnel,
        "locality_insights": locality_insights,
        "ai_insights": ai_insights,
        "swot": swot,
    }
