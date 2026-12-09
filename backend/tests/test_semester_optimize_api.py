from datetime import date
from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from fastapi import HTTPException

from app.api.semester_optimize import _working_days, optimize_semester
from app.models.calendar import AcademicTerm
from app.models.models import AcademicGroup, Constraint


class FakeQuery:
    def __init__(self, *, first=None, count=0, all_rows=None):
        self.first_result = first
        self.count_result = count
        self.all_result = all_rows or []

    def filter(self, *args, **kwargs):
        return self

    def order_by(self, *args, **kwargs):
        return self

    def first(self):
        return self.first_result

    def count(self):
        return self.count_result

    def all(self):
        return self.all_result

    def join(self, *args, **kwargs):
        return self


def test_optimize_returns_404_when_term_does_not_exist():
    db = Mock()
    db.query.return_value = FakeQuery(first=None)

    with pytest.raises(HTTPException) as exc:
        optimize_semester(term_id=999, db=db)

    assert exc.value.status_code == 404
    assert exc.value.detail == "Academic term not found."


def test_optimize_rejects_malformed_saved_dynamic_constraint():
    term = SimpleNamespace(
        term_id=7,
        academic_year="2026-27",
        start_date=date(2026, 7, 1),
        end_date=date(2026, 12, 31),
        working_days_json='["Monday","Tuesday","Wednesday","Thursday","Friday"]',
    )
    db = Mock()

    def query_for(model):
        if model is AcademicTerm:
            return FakeQuery(first=term)
        if model is AcademicGroup:
            return FakeQuery(all_rows=[])
        if model is Constraint:
            return FakeQuery(all_rows=[
                SimpleNamespace(constraint_id=4, parameters_json="{not-json")
            ])
        raise AssertionError(f"Unexpected database query after malformed constraint: {model}")

    db.query.side_effect = query_for

    with pytest.raises(HTTPException) as exc:
        optimize_semester(term_id=7, db=db)

    assert exc.value.status_code == 409
    assert "Saved dynamic constraint 4 is invalid" in exc.value.detail
    db.commit.assert_not_called()
    db.add.assert_not_called()


def test_optimize_rejects_unsupported_saved_soft_priority():
    term = SimpleNamespace(
        term_id=7,
        academic_year="2026-27",
        start_date=date(2026, 7, 1),
        end_date=date(2026, 12, 31),
        working_days_json='["Monday","Tuesday","Wednesday","Thursday","Friday"]',
    )
    payload = {
        "constraint_type": "soft",
        "weight": 1.5,
        "expression": {"kind": "forbid", "filter": {
            "kind": "atomic", "field": "day", "operator": "eq", "value": "Monday"
        }},
        "explanation": "Avoid Monday",
    }
    import json
    db = Mock()

    def query_for(model):
        if model is AcademicTerm:
            return FakeQuery(first=term)
        if model is AcademicGroup:
            return FakeQuery(all_rows=[])
        if model is Constraint:
            return FakeQuery(all_rows=[
                SimpleNamespace(constraint_id=5, constraint_type="soft", parameters_json=json.dumps(payload))
            ])
        raise AssertionError(f"Unexpected database query after invalid priority: {model}")

    db.query.side_effect = query_for
    with pytest.raises(HTTPException) as exc:
        optimize_semester(term_id=7, db=db)

    assert exc.value.status_code == 409
    assert "Saved dynamic constraint 5 is invalid" in exc.value.detail
    db.commit.assert_not_called()
    db.add.assert_not_called()


def test_optimize_rejects_saved_constraint_type_mismatch():
    term = SimpleNamespace(
        term_id=7,
        academic_year="2026-27",
        start_date=date(2026, 7, 1),
        end_date=date(2026, 12, 31),
        working_days_json='["Monday","Tuesday","Wednesday","Thursday","Friday"]',
    )
    payload = {
        "constraint_type": "hard",
        "expression": {"kind": "forbid", "filter": {
            "kind": "atomic", "field": "day", "operator": "eq", "value": "Monday"
        }},
        "explanation": "No Monday classes",
    }
    import json
    db = Mock()

    def query_for(model):
        if model is AcademicTerm:
            return FakeQuery(first=term)
        if model is AcademicGroup:
            return FakeQuery(all_rows=[])
        if model is Constraint:
            return FakeQuery(all_rows=[
                SimpleNamespace(constraint_id=6, constraint_type="soft", parameters_json=json.dumps(payload))
            ])
        raise AssertionError(f"Unexpected database query after type mismatch: {model}")

    db.query.side_effect = query_for
    with pytest.raises(HTTPException) as exc:
        optimize_semester(term_id=7, db=db)

    assert exc.value.status_code == 409
    assert "Saved dynamic constraint 6 is invalid" in exc.value.detail
    db.commit.assert_not_called()
    db.add.assert_not_called()



def test_optimize_requires_subjects_and_assignments_for_the_selected_term():
    from app.models.models import Room, Subject, SubjectDefinition, Teacher, TeachingAssignment, TimeSlot

    term = SimpleNamespace(
        term_id=7,
        academic_year="2026-27",
        start_date=date(2026, 7, 1),
        end_date=date(2026, 12, 31),
        working_days_json='["Monday","Tuesday","Wednesday","Thursday","Friday"]',
    )
    db = Mock()

    def query_for(model):
        if model is AcademicTerm:
            return FakeQuery(first=term)
        if model is Constraint:
            return FakeQuery(all_rows=[])
        if model is TimeSlot:
            return FakeQuery(all_rows=[SimpleNamespace(slot_id=1, day="Wednesday", period_number=1)])
        if model is Teacher:
            return FakeQuery(all_rows=[SimpleNamespace(teacher_id=4, max_periods_per_day=6)])
        if model is Room:
            return FakeQuery(all_rows=[SimpleNamespace(room_id=5, room_type="classroom")])
        if model is TeachingAssignment:
            return FakeQuery(all_rows=[])
        if model is Subject:
            return FakeQuery(all_rows=[])
        raise AssertionError(f"Unexpected database query: {model}")

    db.query.side_effect = query_for
    with pytest.raises(HTTPException) as exc:
        optimize_semester(term_id=7, db=db)

    assert exc.value.status_code == 409
    assert "semester subjects" in exc.value.detail
    db.commit.assert_not_called()
    db.add.assert_not_called()


def test_working_days_rejects_invalid_json():
    term = SimpleNamespace(working_days_json="{not-json")

    with pytest.raises(HTTPException) as exc:
        _working_days(term)

    assert exc.value.status_code == 422


def test_working_days_rejects_unknown_day_names():
    term = SimpleNamespace(working_days_json='["Monday","Funday"]')

    with pytest.raises(HTTPException) as exc:
        _working_days(term)

    assert exc.value.status_code == 422


def test_working_days_accepts_valid_configured_days():
    term = SimpleNamespace(working_days_json='["Monday","Saturday"]')

    assert _working_days(term) == {"Monday", "Saturday"}


def _persistence_db(monkeypatch, solver_result):
    from app.models.calendar import CalendarEvent
    from app.models.models import Room, Subject, SubjectDefinition, Teacher, TeacherAvailability, TeacherDateUnavailability, TeachingAssignment, TimeSlot
    from app.models.semester import ScheduledSession, TimetableVersion
    import app.api.semester_optimize as api

    term = SimpleNamespace(
        term_id=7,
        academic_year="2026-27",
        start_date=date(2026, 7, 1),
        end_date=date(2026, 7, 7),
        working_days_json='["Wednesday"]',
    )
    rows = {
        AcademicTerm: FakeQuery(first=term),
        Constraint: FakeQuery(count=0),
        TimeSlot: FakeQuery(all_rows=[SimpleNamespace(slot_id=1, day="Wednesday", period_number=1)]),
        TeachingAssignment: FakeQuery(all_rows=[SimpleNamespace(teacher_id=4, subject_id=2, definition_id=10)]),
        SubjectDefinition: FakeQuery(all_rows=[SimpleNamespace(definition_id=10, term_id=7, group_id=1)]),
        Subject: FakeQuery(all_rows=[SimpleNamespace(subject_id=2, class_id=3, periods_per_week=1, subject_type="theory", term_id=7)]),
        Teacher: FakeQuery(all_rows=[SimpleNamespace(teacher_id=4, max_periods_per_day=6)]),
        Room: FakeQuery(all_rows=[SimpleNamespace(room_id=5, room_type="classroom")]),
        CalendarEvent: FakeQuery(all_rows=[]),
        TeacherAvailability: FakeQuery(all_rows=[]),
        TeacherDateUnavailability: FakeQuery(all_rows=[]),
        TimetableVersion: FakeQuery(first=None),
    }
    db = Mock()
    db.query.side_effect = lambda model: rows[model]
    added = []
    db.add.side_effect = added.append
    def flush():
        for obj in added:
            if isinstance(obj, TimetableVersion):
                obj.version_id = 70
    db.flush.side_effect = flush
    def refresh(version):
        version.sessions = [
            obj for obj in added if isinstance(obj, ScheduledSession)
        ]
        for index, session in enumerate(version.sessions, start=1):
            session.session_id = index
    db.refresh.side_effect = refresh
    monkeypatch.setattr(api, "solve_semester_schedule", lambda data, max_time_seconds: solver_result)
    return db, added


def test_optimize_saves_feasible_result_as_new_draft(monkeypatch):
    session = {
        "session_date": date(2026, 7, 1),
        "weekday": "Wednesday",
        "period_number": 1,
        "slot_id": 1,
        "class_id": 3,
        "subject_id": 2,
        "teacher_id": 4,
        "room_id": 5,
        "is_locked": False,
    }
    db, added = _persistence_db(
        monkeypatch,
        {"status": "feasible", "objective_value": 0, "sessions": [session]},
    )

    response = optimize_semester(term_id=7, created_by="tester", notes="test draft", db=db)

    versions = [obj for obj in added if isinstance(obj, __import__(
        "app.models.semester", fromlist=["TimetableVersion"]
    ).TimetableVersion)]
    saved_sessions = [obj for obj in added if isinstance(obj, __import__(
        "app.models.semester", fromlist=["ScheduledSession"]
    ).ScheduledSession)]
    assert len(versions) == 1
    assert versions[0].status == "draft"
    assert versions[0].version_number == 1
    assert versions[0].created_by == "tester"
    assert len(saved_sessions) == 1
    assert response["draft_only"] is True
    assert response["session_count"] == 1
    assert response["sessions"][0]["session_id"] == 1
    db.commit.assert_called_once()


def test_infeasible_result_does_not_persist_a_draft(monkeypatch):
    db, added = _persistence_db(
        monkeypatch,
        {"status": "infeasible", "reason": "locked session conflict", "sessions": []},
    )

    with pytest.raises(HTTPException) as exc:
        optimize_semester(term_id=7, db=db)

    assert exc.value.status_code == 409
    assert exc.value.detail["status"] == "infeasible"
    assert not added
    db.commit.assert_not_called()


def test_optimize_applies_global_and_matching_semester_constraints_only(monkeypatch):
    import json
    import app.api.semester_optimize as api
    from app.models.models import Constraint

    global_payload = {
        "constraint_type": "hard",
        "expression": {"kind": "forbid", "filter": {
            "kind": "atomic", "field": "day", "operator": "eq", "value": "Monday"
        }},
        "explanation": "Global rule",
        "assumptions": [],
    }
    term_payload = {
        "constraint_type": "hard",
        "expression": {"kind": "forbid", "filter": {
            "kind": "atomic", "field": "day", "operator": "eq", "value": "Tuesday"
        }},
        "explanation": "Semester 7 rule",
        "assumptions": [],
    }
    other_term_payload = {
        "constraint_type": "hard",
        "expression": {"kind": "forbid", "filter": {
            "kind": "atomic", "field": "day", "operator": "eq", "value": "Friday"
        }},
        "explanation": "Semester 8 rule",
        "assumptions": [],
    }
    saved = [
        SimpleNamespace(constraint_id=1, constraint_type="hard", parameters_json=json.dumps(global_payload)),
        SimpleNamespace(constraint_id=2, constraint_type="hard", parameters_json=json.dumps({
            "scope": {"term_id": 7}, "constraint": term_payload,
        })),
        SimpleNamespace(constraint_id=3, constraint_type="hard", parameters_json=json.dumps({
            "scope": {"term_id": 8}, "constraint": other_term_payload,
        })),
    ]
    db, _ = _persistence_db(monkeypatch, {"status": "infeasible", "reason": "test", "sessions": []})
    original_query = db.query.side_effect
    db.query.side_effect = lambda model: FakeQuery(all_rows=saved) if model is Constraint else original_query(model)
    captured = {}
    def capture_solver(data, max_time_seconds):
        captured["constraints"] = data["dynamic_constraints"]
        return {"status": "infeasible", "reason": "test", "sessions": []}
    monkeypatch.setattr(api, "solve_semester_schedule", capture_solver)

    with pytest.raises(HTTPException) as exc:
        optimize_semester(term_id=7, db=db)

    assert exc.value.status_code == 409
    assert [constraint.explanation for constraint in captured["constraints"]] == [
        "Global rule", "Semester 7 rule"
    ]
    db.commit.assert_not_called()


def test_optimize_reschedules_baseline_sessions_violating_new_hard_forbid():
    import json
    from app.api.semester_optimize import OptimizeSemesterRequest
    from app.models.calendar import CalendarEvent
    from app.models.models import (
        Room,
        Subject,
        SubjectDefinition,
        Teacher,
        TeacherAvailability,
        TeacherDateUnavailability,
        TeachingAssignment,
        TimeSlot,
        Timetable,
    )
    from app.models.semester import ScheduledSession, TimetableVersion

    term = SimpleNamespace(
        term_id=7,
        academic_year="2026-27",
        start_date=date(2026, 7, 6),
        end_date=date(2026, 7, 6),
        working_days_json='["Monday"]',
    )
    rule_payload = {
        "constraint_type": "hard",
        "expression": {
            "kind": "forbid",
            "filter": {
                "kind": "and",
                "conditions": [
                    {"kind": "atomic", "field": "room", "operator": "eq", "value": "101"},
                    {"kind": "atomic", "field": "day", "operator": "eq", "value": "Monday"},
                    {"kind": "atomic", "field": "period", "operator": "eq", "value": 1},
                ],
            },
        },
        "explanation": "Room 101 may not be scheduled on Monday during period 1.",
        "assumptions": [],
    }
    baseline_session = SimpleNamespace(
        session_id=10,
        session_date=date(2026, 7, 6),
        weekday="Monday",
        period_number=1,
        slot_id=1,
        class_id=3,
        subject_id=2,
        teacher_id=4,
        room_id=1,
        session_status="scheduled",
        is_locked=False,
        lock_reason=None,
        original_session_id=None,
        source_event_id=None,
        outcome_note=None,
        replacement_approved=False,
    )
    baseline_version = SimpleNamespace(version_number=1, status="published", sessions=[baseline_session])
    slots = [
        SimpleNamespace(slot_id=1, day="Monday", period_number=1),
        SimpleNamespace(slot_id=2, day="Monday", period_number=2),
    ]
    rooms = [
        SimpleNamespace(room_id=1, room_number="101", room_type="classroom"),
        SimpleNamespace(room_id=2, room_number="102", room_type="classroom"),
    ]
    rows = {
        AcademicTerm: FakeQuery(first=term),
        Constraint: FakeQuery(all_rows=[
            SimpleNamespace(constraint_id=11, constraint_type="hard", parameters_json=json.dumps(rule_payload))
        ]),
        TimeSlot: FakeQuery(all_rows=slots),
        TeachingAssignment: FakeQuery(all_rows=[SimpleNamespace(teacher_id=4, subject_id=2, definition_id=10)]),
        SubjectDefinition: FakeQuery(all_rows=[SimpleNamespace(definition_id=10, term_id=7, group_id=1)]),
        Subject: FakeQuery(all_rows=[SimpleNamespace(subject_id=2, class_id=3, periods_per_week=1, subject_type="theory", term_id=7)]),
        Teacher: FakeQuery(all_rows=[SimpleNamespace(teacher_id=4, max_periods_per_day=6)]),
        Room: FakeQuery(all_rows=rooms),
        CalendarEvent: FakeQuery(all_rows=[]),
        TeacherAvailability: FakeQuery(all_rows=[]),
        TeacherDateUnavailability: FakeQuery(all_rows=[]),
        TimetableVersion: FakeQuery(first=baseline_version, all_rows=[baseline_version]),
        Timetable: FakeQuery(all_rows=[]),
    }

    class RoomAwareQuery(FakeQuery):
        def filter(self, *args, **kwargs):
            return self

    def query_for(model):
        q = rows[model]
        return RoomAwareQuery(first=q.first_result, count=q.count_result, all_rows=q.all_result)

    db = Mock()
    db.query.side_effect = query_for
    added = []
    db.add.side_effect = added.append

    def flush():
        for obj in added:
            if isinstance(obj, TimetableVersion):
                obj.version_id = 71

    def refresh(version):
        version.sessions = [obj for obj in added if isinstance(obj, ScheduledSession)]
        for idx, sess in enumerate(version.sessions, start=1):
            sess.session_id = idx

    db.flush.side_effect = flush
    db.refresh.side_effect = refresh

    response = optimize_semester(
        term_id=7,
        payload=OptimizeSemesterRequest(rebuild_from_weekly=False),
        db=db,
    )

    assert response["session_count"] == 1
    assert response["sessions"][0]["room_id"] == 2
    assert response["sessions"][0]["period_number"] == 1
