from types import SimpleNamespace
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.models.calendar import AcademicTerm
from app.models.models import (
    Class, Subject, Teacher, Room, TimeSlot,
    TeacherSubject, TeacherAvailability, Constraint
)

_SOLVER_BUNDLE_SQL = text("""
SELECT json_build_object(
    'classes', COALESCE((SELECT json_agg(row_to_json(c)) FROM (SELECT class_id, class_name FROM class) c), '[]'::json),
    'active_term_id', (SELECT term_id FROM academic_term WHERE status = 'active' ORDER BY start_date DESC, term_id DESC LIMIT 1),
    'all_subjects', COALESCE((SELECT json_agg(row_to_json(s)) FROM (SELECT subject_id, term_id, subject_name, periods_per_week, total_hours, lecture_duration, subject_type, class_id FROM subject) s), '[]'::json),
    'teachers', COALESCE((SELECT json_agg(row_to_json(t)) FROM (SELECT teacher_id, teacher_name, max_periods_per_day FROM teacher) t), '[]'::json),
    'rooms', COALESCE((SELECT json_agg(row_to_json(r)) FROM (SELECT room_id, room_number, room_type FROM room) r), '[]'::json),
    'slots', COALESCE((SELECT json_agg(row_to_json(sl)) FROM (SELECT slot_id, day, period_number FROM timeslot) sl), '[]'::json),
    'ts_links', COALESCE((SELECT json_agg(row_to_json(ts)) FROM (SELECT teacher_id, subject_id FROM teacher_subject) ts), '[]'::json),
    'avail', COALESCE((SELECT json_agg(row_to_json(a)) FROM (SELECT teacher_id, slot_id, is_available FROM teacher_availability WHERE is_available = false) a), '[]'::json),
    'constraints', COALESCE((SELECT json_agg(row_to_json(cn)) FROM (SELECT constraint_id, constraint_name, constraint_type, parameters_json FROM "constraint" ORDER BY constraint_id ASC) cn), '[]'::json)
)
""")


def _try_postgres_fast_load(db: Session, cache_target: dict | None = None) -> dict | None:
    """Fetch all solver & validation tables in one Postgres roundtrip when available."""
    if not isinstance(db, Session):
        return None
    bind = db.get_bind() if hasattr(db, "get_bind") else getattr(db, "bind", None)
    if bind is None or getattr(getattr(bind, "dialect", None), "name", None) != "postgresql":
        return None

    bundle = db.execute(_SOLVER_BUNDLE_SQL).scalar()
    if not isinstance(bundle, dict):
        return None

    classes = [SimpleNamespace(**row) for row in (bundle.get("classes") or ())]
    active_term_id = bundle.get("active_term_id")
    all_subjects = [SimpleNamespace(**row) for row in (bundle.get("all_subjects") or ())]
    if active_term_id is not None:
        subjects = [s for s in all_subjects if s.term_id == active_term_id]
    else:
        subjects = [s for s in all_subjects if s.term_id is None]
    teachers = [SimpleNamespace(**row) for row in (bundle.get("teachers") or ())]
    rooms = [SimpleNamespace(**row) for row in (bundle.get("rooms") or ())]
    slots = [SimpleNamespace(**row) for row in (bundle.get("slots") or ())]
    ts_links = [SimpleNamespace(**row) for row in (bundle.get("ts_links") or ())]
    avail = [SimpleNamespace(**row) for row in (bundle.get("avail") or ())]
    constraints = [SimpleNamespace(**row) for row in (bundle.get("constraints") or ())]

    if cache_target is not None:
        cache_target[Class] = classes
        cache_target[Subject] = all_subjects
        cache_target[Teacher] = teachers
        cache_target[Room] = rooms
        cache_target[TimeSlot] = slots
        cache_target[Constraint] = constraints

    return {
        "classes": classes,
        "subjects": subjects,
        "teachers": teachers,
        "rooms": rooms,
        "slots": slots,
        "ts_links": ts_links,
        "avail": avail,
    }


def load_solver_data(db: Session, cache_target: dict | None = None) -> dict:
    """Load all scheduling data from DB into solver-friendly format."""
    fast = _try_postgres_fast_load(db, cache_target=cache_target)
    if fast is not None:
        classes = fast["classes"]
        subjects = fast["subjects"]
        teachers = fast["teachers"]
        rooms = fast["rooms"]
        slots = fast["slots"]
        ts_links = fast["ts_links"]
        avail = fast["avail"]
    else:
        classes = db.query(Class).all()
        active_term = db.query(AcademicTerm).filter(
            AcademicTerm.status == "active"
        ).order_by(AcademicTerm.start_date.desc(), AcademicTerm.term_id.desc()).first()
        if active_term:
            # Never fall back to unscoped/older subject rows when a semester exists:
            # an empty term must stay empty until its own subjects are configured.
            subjects = db.query(Subject).filter(Subject.term_id == active_term.term_id).all()
        else:
            subjects = db.query(Subject).filter(Subject.term_id.is_(None)).all()
        teachers = db.query(Teacher).all()
        rooms = db.query(Room).all()
        slots = db.query(TimeSlot).all()
        ts_links = db.query(TeacherSubject).all()
        avail = db.query(TeacherAvailability).filter(TeacherAvailability.is_available == False).all()
    return {
        "db": db,
        "subject_ids": [s.subject_id for s in subjects],
        "class_ids": [c.class_id for c in classes],
        "subject_map": {s.subject_id: s.class_id for s in subjects},
        "subject_periods": {s.subject_id: s.periods_per_week for s in subjects},
        "subject_types": {s.subject_id: s.subject_type for s in subjects},
        "teacher_ids": [t.teacher_id for t in teachers],
        "teacher_max_periods": {t.teacher_id: t.max_periods_per_day for t in teachers},
        "room_ids": [r.room_id for r in rooms],
        "room_types": {r.room_id: r.room_type for r in rooms},
        "slot_ids": [s.slot_id for s in slots],
        "slots_by_day": _group_slots_by_day(slots),
        "teacher_subjects": _build_teacher_subject_map(ts_links),
        "unavailable_pairs": {(a.teacher_id, a.slot_id) for a in avail},
        "lab_subjects": {s.subject_id for s in subjects if s.subject_type == "lab"},
        "lab_rooms": {r.room_id for r in rooms if r.room_type == "lab"},
        "slot_day": {s.slot_id: s.day for s in slots},
        "slot_period": {s.slot_id: s.period_number for s in slots},
    }

def _group_slots_by_day(slots) -> dict:
    result = {}
    for s in slots:
        result.setdefault(s.day, []).append(s)
    return {day: [s.slot_id for s in sorted(day_slots, key=lambda s: s.period_number)] for day, day_slots in result.items()}

def _build_teacher_subject_map(ts_links) -> dict:
    result = {}
    for link in ts_links:
        result.setdefault(link.teacher_id, []).append(link.subject_id)
    return result
