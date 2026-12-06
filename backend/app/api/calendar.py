import json
import re
from datetime import date, datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File, Response
from pydantic import BaseModel, Field, model_validator
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_db
from app.models.calendar import AcademicTerm, CalendarEvent, MakeUpSession
from app.models.models import Constraint, Subject, SubjectDefinition, TeacherSubject, Timetable, TeachingAssignment
from app.models.semester import TimetableVersion

router = APIRouter(prefix="/calendar", tags=["academic-calendar"])
WEEKDAYS = {"Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"}


def _normalize_academic_year(value: str) -> str:
    """Canonicalize AY labels so terms and academic groups use the same format."""
    text = re.sub(r"\s+", "", str(value or "").strip()).replace("–", "-").replace("—", "-").replace("−", "-")
    match = re.fullmatch(r"(\d{4})[-/](\d{2}|\d{4})", text)
    if match:
        start, end = match.groups()
        return f"{start}-{end[-2:]}"
    return text


class TermCreate(BaseModel):
    academic_year: str = Field(min_length=1, max_length=20)
    term_name: str = Field(min_length=1, max_length=80)
    start_date: date
    end_date: date
    holiday_region: str = Field(default="Maharashtra, India", min_length=1, max_length=120)
    timezone: str = Field(default="Asia/Kolkata", min_length=1, max_length=64)
    reschedule_policy: Literal["cancel", "suggest", "automatic"] = "suggest"
    status: Literal["draft", "active", "archived"] = "draft"

    @model_validator(mode="after")
    def validate_dates_and_days(self):
        if self.end_date < self.start_date:
            raise ValueError("Term end date must be on or after the start date.")
        return self


class TermUpdate(BaseModel):
    academic_year: str | None = Field(default=None, min_length=1, max_length=20)
    term_name: str | None = Field(default=None, min_length=1, max_length=80)
    start_date: date | None = None
    end_date: date | None = None
    holiday_region: str | None = Field(default=None, min_length=1, max_length=120)
    timezone: str | None = Field(default=None, min_length=1, max_length=64)
    reschedule_policy: Literal["cancel", "suggest", "automatic"] | None = None
    status: Literal["draft", "active", "archived"] | None = None


class EventCreate(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    event_type: Literal["holiday", "vacation", "exam", "event", "closure", "working_day"] = "holiday"
    start_date: date
    end_date: date
    is_closure: bool = True
    is_working_day_override: bool | None = None
    suppresses_lectures: bool = False
    preferred_replacement_date: date | None = None
    preferred_replacement_period: int | None = Field(default=None, ge=1, le=20)
    target_scope: str | None = Field(default="All Institution", max_length=80)
    reserved_rooms: str | None = Field(default=None, max_length=160)
    source: str = Field(default="manual", max_length=200)
    approval_status: Literal["pending", "approved", "rejected"] = "pending"
    notes: str | None = None

    @model_validator(mode="after")
    def validate_dates(self):
        if self.end_date < self.start_date:
            raise ValueError("Event end date must be on or after its start date.")
        if self.event_type == "working_day":
            self.is_closure = False
            self.is_working_day_override = True
        # Auto-enable lecture suppression for exam and assessment types
        # Exams do not close the institution, but regular lectures are suppressed
        if self.event_type in {"exam"} or "assessment" in self.title.lower() or "exam" in self.title.lower():
            if not self.suppresses_lectures:
                self.suppresses_lectures = True
            if self.event_type == "exam":
                self.is_closure = False
        return self


class MakeUpSessionCreate(BaseModel):
    original_date: date
    makeup_date: date
    class_id: int
    subject_id: int
    teacher_id: int
    room_id: int | None = None
    slot_id: int | None = None
    period_number: int | None = None
    reason: str | None = Field(default="Compensatory lecture", max_length=200)
    notes: str | None = None


def serialize_term(term: AcademicTerm):
    return {
        "term_id": term.term_id,
        "academic_year": term.academic_year,
        "term_name": term.term_name,
        "start_date": term.start_date.isoformat(),
        "end_date": term.end_date.isoformat(),
        "holiday_region": term.holiday_region,
        "timezone": term.timezone,
        "reschedule_policy": term.reschedule_policy,
        "status": term.status,
        "created_at": term.created_at.isoformat() if term.created_at else None,
    }


def serialize_event(event: CalendarEvent):
    return {
        "event_id": event.event_id,
        "term_id": event.term_id,
        "title": event.title,
        "event_type": event.event_type,
        "start_date": event.start_date.isoformat(),
        "end_date": event.end_date.isoformat(),
        "is_closure": event.is_closure,
        "is_working_day_override": event.is_working_day_override,
        "suppresses_lectures": event.suppresses_lectures if event.suppresses_lectures is not None else False,
        "preferred_replacement_date": event.preferred_replacement_date.isoformat() if event.preferred_replacement_date else None,
        "preferred_replacement_period": event.preferred_replacement_period,
        "target_scope": getattr(event, "target_scope", "All Institution") or "All Institution",
        "reserved_rooms": getattr(event, "reserved_rooms", None),
        "source": event.source,
        "approval_status": event.approval_status,
        "notes": event.notes,
    }


def serialize_makeup_session(session: MakeUpSession):
    return {
        "session_id": session.session_id,
        "term_id": session.term_id,
        "original_date": session.original_date.isoformat(),
        "makeup_date": session.makeup_date.isoformat(),
        "class_id": session.class_id,
        "subject_id": session.subject_id,
        "teacher_id": session.teacher_id,
        "room_id": session.room_id,
        "slot_id": session.slot_id,
        "period_number": session.period_number,
        "reason": session.reason,
        "status": session.status,
        "notes": session.notes,
        "created_at": session.created_at.isoformat() if session.created_at else None,
    }


def get_term_or_404(db: Session, term_id: int):
    term = db.query(AcademicTerm).filter(AcademicTerm.term_id == term_id).first()
    if not term:
        raise HTTPException(status_code=404, detail="Academic term not found.")
    return term


def _overlapping_events(existing_events, start_date: date, end_date: date, exclude_event_id: int | None = None):
    """Return non-rejected calendar entries whose date ranges overlap the proposed range."""
    return [
        event for event in existing_events
        if event.event_id != exclude_event_id
        and event.approval_status != "rejected"
        and event.start_date <= end_date
        and event.end_date >= start_date
    ]


@router.get("/terms")
def list_terms(db: Session = Depends(get_db)):
    terms = db.query(AcademicTerm).order_by(AcademicTerm.start_date.desc(), AcademicTerm.term_id.desc()).all()
    return [serialize_term(term) for term in terms]


@router.post("/terms", status_code=201)
def create_term(payload: TermCreate, db: Session = Depends(get_db)):
    term = AcademicTerm(
        academic_year=_normalize_academic_year(payload.academic_year),
        term_name=payload.term_name.strip(),
        start_date=payload.start_date,
        end_date=payload.end_date,
        holiday_region=payload.holiday_region.strip(),
        timezone=payload.timezone.strip(),
        reschedule_policy=payload.reschedule_policy,
        status=payload.status,
    )
    # The admin workflow supports one active semester at a time.
    if term.status == "active":
        db.query(AcademicTerm).filter(AcademicTerm.status == "active").update(
            {AcademicTerm.status: "archived"}, synchronize_session=False
        )
    db.add(term)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="A term with this academic year and name already exists.")
    db.refresh(term)
    return serialize_term(term)


@router.patch("/terms/{term_id}")
def update_term(term_id: int, payload: TermUpdate, db: Session = Depends(get_db)):
    term = get_term_or_404(db, term_id)
    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        if value is not None:
            if field == "academic_year":
                value = _normalize_academic_year(value)
            setattr(term, field, value)
    if term.status == "active":
        db.query(AcademicTerm).filter(
            AcademicTerm.term_id != term_id,
            AcademicTerm.status == "active",
        ).update({AcademicTerm.status: "archived"}, synchronize_session=False)
    if term.end_date < term.start_date:
        raise HTTPException(status_code=422, detail="Term end date must be on or after the start date.")
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="A term with this academic year and name already exists.")
    db.refresh(term)
    return serialize_term(term)


@router.delete("/terms/{term_id}", status_code=204)
def delete_term(term_id: int, db: Session = Depends(get_db)):
    """Delete one term's data while preserving global structure and other terms."""
    term = get_term_or_404(db, term_id)
    try:
        # Delete only versions belonging to this term. Their dated sessions are
        # removed through the ORM relationship/cascade.
        versions = db.query(TimetableVersion).filter(TimetableVersion.term_id == term_id).all()
        for version in versions:
            db.delete(version)
        db.flush()

        db.query(CalendarEvent).filter(CalendarEvent.term_id == term_id).delete(synchronize_session=False)

        # Remove only constraints explicitly scoped to this term; global rules
        # and other terms' constraints remain intact.
        for rule in db.query(Constraint).all():
            try:
                stored = json.loads(rule.parameters_json or "{}")
            except (TypeError, ValueError):
                continue
            scope = stored.get("scope") if isinstance(stored, dict) else None
            if isinstance(scope, dict) and scope.get("term_id") == term_id:
                db.delete(rule)

        # Subjects and assignments belong to one term. Global departments,
        # divisions/classes, teachers, rooms, time slots and other semesters'
        # subject rows/assignments must remain untouched.
        definitions = db.query(SubjectDefinition).filter(
            SubjectDefinition.term_id == term_id
        ).all()
        definition_ids = [row.definition_id for row in definitions]
        if definition_ids:
            db.query(TeachingAssignment).filter(
                TeachingAssignment.definition_id.in_(definition_ids)
            ).delete(synchronize_session=False)
            db.query(SubjectDefinition).filter(
                SubjectDefinition.term_id == term_id
            ).delete(synchronize_session=False)

        term_subjects = db.query(Subject).filter(Subject.term_id == term_id).all()
        subject_ids = [row.subject_id for row in term_subjects]
        if subject_ids:
            db.query(TeacherSubject).filter(
                TeacherSubject.subject_id.in_(subject_ids)
            ).delete(synchronize_session=False)
            db.query(Timetable).filter(
                Timetable.subject_id.in_(subject_ids)
            ).delete(synchronize_session=False)
            db.query(Subject).filter(
                Subject.subject_id.in_(subject_ids)
            ).delete(synchronize_session=False)

        db.delete(term)
        db.flush()
        if term.status == "active":
            db.query(AcademicTerm).filter(AcademicTerm.status == "active").update(
                {AcademicTerm.status: "archived"}, synchronize_session=False
            )
            next_term = db.query(AcademicTerm).order_by(
                AcademicTerm.start_date.desc(), AcademicTerm.term_id.desc()
            ).first()
            if next_term:
                next_term.status = "active"
        db.commit()
    except Exception:
        db.rollback()
        raise
    return None


@router.post("/terms/{term_id}/holidays/import")
def import_public_holidays(term_id: int, db: Session = Depends(get_db)):
    """Import the college's built-in AY 2026-27 semester-I calendar dates.

    These are taken from the academic activity calendar supplied by the
    institution. Government/public-holiday feeds are not used as the source
    of truth for college-specific dates.
    """
    term = get_term_or_404(db, term_id)
    built_in_events = [
        ("2026-08-15", "Independence Day", "holiday", True),
        ("2026-08-26", "Eid-e-Milad", "holiday", True),
        ("2026-08-31", "College Foundation Day", "event", False),
        ("2026-09-07", "Mid-Semester Examination (MSE)", "exam", True),
        ("2026-09-08", "Mid-Semester Examination (MSE)", "exam", True),
        ("2026-09-09", "Mid-Semester Examination (MSE)", "exam", True),
        ("2026-09-10", "Mid-Semester Examination (MSE)", "exam", True),
        ("2026-09-11", "Mid-Semester Examination (MSE)", "exam", True),
        ("2026-09-12", "Mid-Semester Examination (MSE)", "exam", True),
        ("2026-09-18", "Gauri Pujan", "holiday", True),
        ("2026-09-25", "Anant Chaturdashi", "holiday", True),
        ("2026-10-02", "Gandhi Jayanti / Dasara", "holiday", True),
        ("2026-10-20", "Vijaya Dashami / Dasara", "holiday", True),
        ("2026-11-06", "Diwali break", "vacation", True),
        ("2026-11-07", "Diwali break", "vacation", True),
        ("2026-11-08", "Diwali break", "vacation", True),
        ("2026-11-09", "Diwali break", "vacation", True),
        ("2026-11-10", "Diwali break", "vacation", True),
        ("2026-11-11", "Diwali break", "vacation", True),
        ("2026-11-12", "Diwali break", "vacation", True),
        ("2026-11-16", "Internal Assessment (GD/PPT, CP)", "exam", True),
        ("2026-11-17", "Internal Assessment (GD/PPT, CP)", "exam", True),
        ("2026-11-18", "Internal Assessment (GD/PPT, CP)", "exam", True),
        ("2026-11-19", "Internal Assessment (GD/PPT, CP)", "exam", True),
        ("2026-11-20", "Internal Assessment (GD/PPT, CP)", "exam", True),
        ("2026-11-21", "Internal Assessment (GD/PPT, CP)", "exam", True),
        ("2026-11-23", "Preparatory Leave (PL)", "vacation", True),
        ("2026-11-24", "Guru Nanak Jayanti", "holiday", True),
        ("2026-11-25", "Preparatory Leave (PL)", "vacation", True),
        ("2026-11-26", "End-Semester Examination (ESE)", "exam", True),
        ("2026-11-27", "End-Semester Examination (ESE)", "exam", True),
        ("2026-11-28", "End-Semester Examination (ESE)", "exam", True),
        ("2026-12-01", "End-Semester Examination (ESE)", "exam", True),
        ("2026-12-02", "End-Semester Examination (ESE)", "exam", True),
        ("2026-12-03", "End-Semester Examination (ESE)", "exam", True),
        ("2026-12-04", "End-Semester Examination (ESE)", "exam", True),
        ("2026-12-05", "End-Semester Examination (ESE)", "exam", True),
        ("2026-12-07", "End-Semester Examination (ESE)", "exam", True),
        ("2026-12-08", "End-Semester Examination (ESE)", "exam", True),
        ("2026-12-09", "End-Semester Examination (ESE)", "exam", True),
        ("2026-12-10", "End-Semester Examination (ESE)", "exam", True),
        ("2026-12-11", "End-Semester Examination (ESE)", "exam", True),
        ("2026-12-12", "End-Semester Examination (ESE)", "exam", True),
        ("2026-12-14", "End-Semester Examination (ESE)", "exam", True),
        ("2026-12-15", "End-Semester Examination (ESE)", "exam", True),
        ("2026-12-25", "Christmas", "holiday", True),
    ]
    imported = 0
    skipped = 0
    for raw_date, title, event_type, is_closure in built_in_events:
        event_date = date.fromisoformat(raw_date)
        if not term.start_date <= event_date <= term.end_date:
            continue
        overlapping = db.query(CalendarEvent).filter(
            CalendarEvent.term_id == term_id,
            CalendarEvent.start_date <= event_date,
            CalendarEvent.end_date >= event_date,
        ).all()
        exists = next((
            event for event in overlapping
            if event.start_date == event_date
            and event.end_date == event_date
            and event.title.strip().casefold() == title.strip().casefold()
        ), None)
        if exists:
            skipped += 1
            continue
        needs_review = bool(overlapping)
        is_exam = event_type == "exam" or "assessment" in title.lower() or "examination" in title.lower()
        db.add(CalendarEvent(
            term_id=term_id,
            title=title,
            event_type=event_type,
            start_date=event_date,
            end_date=event_date,
            is_closure=False if is_exam else is_closure,
            is_working_day_override=False,
            suppresses_lectures=True if is_exam else False,
            source="College Academic Activity Calendar AY 2026-27 Sem I",
            approval_status="pending",
            notes=(
                "Overlaps another calendar entry; administrator review required."
                if needs_review else
                "Imported from the college-provided academic activity calendar. Please verify against the latest official circular."
            ),
        ))
        imported += 1
    db.commit()
    return {
        "imported": imported,
        "skipped": skipped,
        "source": "College Academic Activity Calendar AY 2026-27 Sem I",
        "message": f"Imported {imported} college calendar entries as pending review. Approve entries individually before they affect the timetable.",
    }



@router.post("/terms/{term_id}/holidays/region")
def import_region_holidays(term_id: int, db: Session = Depends(get_db)):
    """Load country/region public holidays, preferring the selected region."""
    from urllib.request import Request, urlopen
    from urllib.error import HTTPError, URLError

    term = get_term_or_404(db, term_id)
    region = (term.holiday_region or "").lower()
    country_map = {
        "india": "IN", "bharat": "IN", "united states": "US", "usa": "US",
        "united kingdom": "GB", "uk": "GB", "canada": "CA", "australia": "AU",
        "united arab emirates": "AE", "uae": "AE", "germany": "DE",
        "france": "FR", "singapore": "SG", "new zealand": "NZ", "ireland": "IE",
        "netherlands": "NL", "spain": "ES", "italy": "IT", "south africa": "ZA",
    }
    country = next((code for name, code in country_map.items() if name in region), None)
    if not country:
        raise HTTPException(status_code=422, detail="No regional feed is configured for this country yet. Upload your institution calendar or add dates manually.")
    imported = skipped = 0
    overlaps = []
    for year in range(term.start_date.year, term.end_date.year + 1):
        request = Request(f"https://date.nager.at/api/v3/PublicHolidays/{year}/{country}", headers={"User-Agent": "TimetablePro/1.0"})
        try:
            with urlopen(request, timeout=10) as response:
                holidays = json.loads(response.read().decode("utf-8"))
        except (HTTPError, URLError, TimeoutError, ValueError):
            # Offline fallback for Maharashtra: dates taken from the Maharashtra
            # Government's 2026 public-holiday notification. Do not silently
            # claim this fallback is complete for other regions/years.
            maharashtra_2026 = [
                ("2026-08-15", "Independence Day"),
                ("2026-08-26", "Eid-e-Milad"),
                ("2026-09-14", "Ganesh Chaturthi"),
                ("2026-10-02", "Mahatma Gandhi Jayanti"),
                ("2026-10-20", "Dasara"),
                ("2026-11-08", "Diwali Amavasya (Laxmi Pujan)"),
                ("2026-11-10", "Diwali (Bali Pratipada)"),
                ("2026-11-24", "Guru Nanak Jayanti"),
                ("2026-12-25", "Christmas"),
            ]
            if country == "IN" and "maharashtra" in region and year == 2026:
                holidays = [
                    {"date": day, "localName": title, "name": title, "counties": ["IN-MH"]}
                    for day, title in maharashtra_2026
                ]
            else:
                raise HTTPException(status_code=502, detail=f"Regional holiday service is unavailable for {year}. No offline fallback is configured for this region/year. Upload your institution calendar or add dates manually.")
        for item in holidays:
            try:
                event_date = date.fromisoformat(item["date"])
            except (KeyError, ValueError):
                continue
            if not term.start_date <= event_date <= term.end_date:
                continue
            subdivisions = item.get("counties") or []
            if "maharashtra" in region and subdivisions and "IN-MH" not in subdivisions:
                continue
            title = item.get("localName") or item.get("name") or "Public holiday"
            overlapping = db.query(CalendarEvent).filter(
                CalendarEvent.term_id == term_id,
                CalendarEvent.start_date <= event_date,
                CalendarEvent.end_date >= event_date,
            ).all()
            exists = next((event for event in overlapping if event.start_date == event_date and event.end_date == event_date and event.title.strip().casefold() == title.strip().casefold()), None)
            if exists:
                skipped += 1
                continue
            needs_review = bool(overlapping)
            for event in overlapping:
                overlaps.append({
                    "imported_title": title,
                    "date": event_date.isoformat(),
                    "existing_title": event.title,
                    "existing_source": event.source,
                    "existing_approval_status": event.approval_status,
                })
            db.add(CalendarEvent(
                term_id=term_id, title=title, event_type="holiday",
                start_date=event_date, end_date=event_date, is_closure=True,
                is_working_day_override=False,
                source=f"Regional public holidays ({term.holiday_region})",
                approval_status="pending",
                notes="Overlaps another calendar entry; administrator review required." if needs_review else "Imported regional public-holiday suggestion. Verify against the relevant government notice.",
            ))
            imported += 1
    db.commit()
    return {
        "imported": imported,
        "skipped": skipped,
        "overlaps": overlaps[:100],
        "source": term.holiday_region,
        "message": f"Loaded {imported} regional holiday dates; {len(overlaps)} overlapping date pairs need administrator review.",
    }


@router.post("/terms/{term_id}/holidays/upload")
async def upload_institution_calendar(term_id: int, file: UploadFile = File(...), db: Session = Depends(get_db)):
    """Import date/title rows from an institution-issued XLSX or CSV calendar."""
    import csv
    import io
    from openpyxl import load_workbook

    term = get_term_or_404(db, term_id)
    filename = (file.filename or "").lower()
    raw = await file.read()
    if len(raw) > 10 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Calendar file must be 10 MB or smaller.")
    rows = []
    try:
        if filename.endswith(".csv"):
            text = raw.decode("utf-8-sig")
            rows = list(csv.reader(io.StringIO(text)))
        elif filename.endswith(".xlsx"):
            workbook = load_workbook(io.BytesIO(raw), read_only=True, data_only=True)
            sheet = workbook.active
            rows = [[cell for cell in row] for row in sheet.iter_rows(values_only=True)]
        elif filename.endswith(".pdf"):
            import re
            from pypdf import PdfReader
            reader = PdfReader(io.BytesIO(raw))
            extracted = "\n".join(page.extract_text() or "" for page in reader.pages)
            if not extracted.strip():
                raise HTTPException(status_code=422, detail="No selectable text was found in this PDF. It may be scanned; use OCR or upload CSV/XLSX.")
            rows = [["Date", "Title", "Type", "Closure"]]
            date_pattern = re.compile(r"(?P<date>\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)(?:\s+\d{4})?)\b)", re.I)
            for line in extracted.splitlines():
                line = re.sub(r"\s+", " ", line).strip(" •|\t-")
                match = date_pattern.search(line)
                if not match:
                    continue
                date_text = match.group("date").strip()
                event_title = (line[:match.start()] + " " + line[match.end():]).strip(" :-|\t•")
                if not event_title or len(event_title) > 160:
                    continue
                if not re.search(r"\d{4}", date_text):
                    date_text = f"{date_text} {term.start_date.year}"
                rows.append([date_text, event_title, "holiday", "yes"])
            if len(rows) == 1:
                raise HTTPException(status_code=422, detail="No recognizable date-and-event rows found in the PDF. Review its layout or upload a CSV/XLSX table.")
        else:
            raise HTTPException(status_code=415, detail="Upload a PDF, .xlsx or .csv calendar file.")
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Could not read this calendar file. Check that it is a valid PDF, .xlsx or UTF-8 CSV.") from exc

    def parse_date(value):
        if isinstance(value, datetime):
            return value.date()
        if isinstance(value, date):
            return value
        if isinstance(value, (int, float)):
            from openpyxl.utils.datetime import from_excel
            return from_excel(value).date()
        value = str(value or "").strip()
        if not value:
            return None
        for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%d-%b-%Y", "%d %b %Y", "%d %B %Y"):
            try:
                return datetime.strptime(value, fmt).date()
            except ValueError:
                pass
        return None

    if not rows:
        raise HTTPException(status_code=400, detail="The file has no rows.")
    normalized = [str(value or "").strip().lower() for value in rows[0]]
    date_index = next((i for i, value in enumerate(normalized) if value in {"date", "start date", "start_date", "day/date"}), None)
    title_index = next((i for i, value in enumerate(normalized) if value in {"title", "event", "holiday", "description", "activity", "occasion"}), None)
    if date_index is None or title_index is None:
        raise HTTPException(status_code=422, detail="Use a table with column headers Date and Title (or Event/Description). Optional columns: End Date, Type, Closure.")
    end_index = next((i for i, value in enumerate(normalized) if value in {"end date", "end_date", "to"}), None)
    type_index = next((i for i, value in enumerate(normalized) if value in {"type", "event type"}), None)
    closure_index = next((i for i, value in enumerate(normalized) if value in {"closure", "no classes", "is closure"}), None)
    imported = skipped = 0
    problems = []
    overlaps = []
    for line, row in enumerate(rows[1:], start=2):
        if max(date_index, title_index) >= len(row):
            continue
        start_date = parse_date(row[date_index])
        title = str(row[title_index] or "").strip()
        if not start_date or not title:
            continue
        end_date = parse_date(row[end_index]) if end_index is not None and end_index < len(row) else start_date
        end_date = end_date or start_date
        if end_date < start_date or start_date < term.start_date or end_date > term.end_date:
            problems.append(f"Row {line}: date range is invalid or outside this term.")
            continue
        event_type = str(row[type_index] or "holiday").strip().lower() if type_index is not None and type_index < len(row) else "holiday"
        type_aliases = {"break": "vacation", "vacation": "vacation", "exam": "exam", "examination": "exam", "event": "event", "working day": "working_day", "working_day": "working_day", "closure": "closure", "holiday": "holiday"}
        event_type = type_aliases.get(event_type, "holiday")
        raw_closure = str(row[closure_index] or "").strip().lower() if closure_index is not None and closure_index < len(row) else ""
        is_closure = event_type == "working_day" or raw_closure in {"yes", "true", "1", "y"} if closure_index is not None else event_type in {"holiday", "vacation", "closure", "working_day"}
        if event_type in {"exam", "event"} and closure_index is None:
            is_closure = False
        suppresses_lectures = (event_type == "exam" or "assessment" in title.lower() or "exam" in title.lower())
        overlapping = db.query(CalendarEvent).filter(
            CalendarEvent.term_id == term_id,
            CalendarEvent.start_date <= end_date,
            CalendarEvent.end_date >= start_date,
        ).all()
        same = next((item for item in overlapping if item.title.strip().casefold() == title.casefold()), None)
        if same:
            skipped += 1
            continue
        for item in overlapping:
            overlaps.append({"imported_title": title, "start_date": start_date.isoformat(), "existing_title": item.title, "existing_start_date": item.start_date.isoformat(), "existing_source": item.source, "existing_approval_status": item.approval_status})
        db.add(CalendarEvent(term_id=term_id, title=title, event_type=event_type, start_date=start_date, end_date=end_date, is_closure=is_closure, is_working_day_override=event_type == "working_day", suppresses_lectures=suppresses_lectures, source=f"Uploaded institution calendar: {file.filename}", approval_status="pending", notes="Imported from institution file. Review and approve this entry in the calendar."))
        imported += 1
    db.commit()
    return {"imported": imported, "skipped": skipped, "problems": problems[:20], "overlaps": overlaps[:100], "source": file.filename, "message": f"Imported {imported} entries as pending review; {skipped} duplicates skipped. {len(overlaps)} overlapping date pairs need administrator review."}


@router.delete("/terms/{term_id}/events/imported")
def delete_imported_events(term_id: int, db: Session = Depends(get_db)):
    """Bulk-remove imported entries for a term while preserving manual additions."""
    get_term_or_404(db, term_id)
    imported_sources = (
        CalendarEvent.source.like("Uploaded institution calendar:%"),
        CalendarEvent.source.like("Regional public holidays%"),
        CalendarEvent.source == "College Academic Activity Calendar AY 2026-27 Sem I",
    )
    query = db.query(CalendarEvent).filter(CalendarEvent.term_id == term_id).filter(
        __import__("sqlalchemy").or_(*imported_sources)
    )
    count = query.count()
    query.delete(synchronize_session=False)
    db.commit()
    return {"deleted": count, "message": f"Removed {count} imported calendar entries. Manually added events were preserved."}


@router.get("/terms/{term_id}/events")
def list_events(term_id: int, from_date: date | None = Query(default=None), to_date: date | None = Query(default=None), db: Session = Depends(get_db)):
    get_term_or_404(db, term_id)
    query = db.query(CalendarEvent).filter(CalendarEvent.term_id == term_id)
    if from_date:
        query = query.filter(CalendarEvent.end_date >= from_date)
    if to_date:
        query = query.filter(CalendarEvent.start_date <= to_date)
    events = query.order_by(CalendarEvent.start_date, CalendarEvent.event_id).all()
    return [serialize_event(event) for event in events]


@router.post("/terms/{term_id}/events", status_code=201)
def create_event(term_id: int, payload: EventCreate, db: Session = Depends(get_db)):
    term = get_term_or_404(db, term_id)
    if payload.start_date < term.start_date or payload.end_date > term.end_date:
        raise HTTPException(status_code=422, detail="Calendar events must fall within the selected term dates.")
    if payload.preferred_replacement_date and not (term.start_date <= payload.preferred_replacement_date <= term.end_date):
        raise HTTPException(status_code=422, detail="Preferred replacement date must fall within the selected term.")
    overlaps = _overlapping_events(
        db.query(CalendarEvent).filter(
            CalendarEvent.term_id == term_id,
            CalendarEvent.start_date <= payload.end_date,
            CalendarEvent.end_date >= payload.start_date,
            CalendarEvent.approval_status != "rejected",
        ).all(),
        payload.start_date,
        payload.end_date,
    )
    event_data = payload.model_dump()
    if overlaps:
        event_data["approval_status"] = "pending"
        review_note = "Overlaps another calendar entry; administrator review required."
        event_data["notes"] = f"{event_data.get('notes') or ''} {review_note}".strip()
    event = CalendarEvent(term_id=term_id, **event_data)
    db.add(event)
    db.commit()
    db.refresh(event)
    return serialize_event(event)



@router.get("/terms/{term_id}/schedule")
def get_term_schedule(term_id: int, version_id: int | None = Query(default=None), db: Session = Depends(get_db)):
    """Return the canonical dated semester version; use legacy weekly pattern before optimization."""
    from datetime import timedelta
    from app.models.models import Timetable, TimeSlot
    from app.models.semester import ScheduledSession

    term = get_term_or_404(db, term_id)
    version_query = db.query(TimetableVersion).filter(TimetableVersion.term_id == term_id)
    if version_id is not None:
        version = version_query.filter(TimetableVersion.version_id == version_id).first()
    else:
        version = version_query.filter(TimetableVersion.status == "published").order_by(
            TimetableVersion.version_number.desc()
        ).first()
        if version is None:
            # Match Weekly Timetable: show the latest draft until a version is published.
            version = version_query.order_by(TimetableVersion.version_number.desc()).first()
    if version:
        sessions = db.query(ScheduledSession).filter(
            ScheduledSession.version_id == version.version_id
        ).order_by(ScheduledSession.session_date, ScheduledSession.period_number, ScheduledSession.class_id).all()
        events = db.query(CalendarEvent).filter(
            CalendarEvent.term_id == term_id,
            CalendarEvent.approval_status == "approved",
        ).order_by(CalendarEvent.start_date, CalendarEvent.event_id).all()
        serialized = [{
            "session_id": item.session_id,
            "date": item.session_date.isoformat(),
            "weekday": item.weekday,
            "status": item.session_status,
            "class_id": item.class_id,
            "subject_id": item.subject_id,
            "teacher_id": item.teacher_id,
            "room_id": item.room_id,
            "slot_id": item.slot_id,
            "period_number": item.period_number,
            "event_titles": [event.title for event in events if event.start_date <= item.session_date <= event.end_date],
            "source_event_id": item.source_event_id,
            "original_session_id": item.original_session_id,
            "outcome_note": item.outcome_note,
        } for item in sessions]
        return {
            "term": serialize_term(term),
            "version": {"version_id": version.version_id, "version_number": version.version_number, "status": version.status},
            "total_sessions": sum(item["status"] == "scheduled" for item in serialized),
            "cancelled_sessions": sum(item["status"] == "cancelled" for item in serialized),
            "sessions": serialized,
            "source": "semester_version",
            "note": "Sessions come from the selected canonical semester timetable version.",
        }

    # Compatibility fallback before the first semester version has been generated.
    weekly_rows = db.query(Timetable).all()
    slots = {slot.slot_id: slot for slot in db.query(TimeSlot).all()}
    events = db.query(CalendarEvent).filter(
        CalendarEvent.term_id == term_id,
        CalendarEvent.approval_status == "approved",
    ).order_by(CalendarEvent.start_date, CalendarEvent.event_id).all()
    working_days = set(json.loads(term.working_days_json or "[]"))
    def events_for(day):
        return [event for event in events if event.start_date <= day <= event.end_date]
    def day_state(day):
        day_events = events_for(day)
        force_working = any(event.is_working_day_override is True for event in day_events)
        closed = any(event.is_closure for event in day_events) and not force_working
        suppressed = any(getattr(event, "suppresses_lectures", False) for event in day_events) and not force_working
        working = (force_working or day.strftime("%A") in working_days) and not closed and not suppressed
        return working, day_events, closed, suppressed
    results = []
    day = term.start_date
    makeup_sessions = (
        db.query(MakeUpSession)
        .filter(MakeUpSession.term_id == term_id, MakeUpSession.status == "approved")
        .all()
    )
    # Map make-up sessions by date and by original date
    makeups_by_date = {}
    compensated_originals = set()
    for ms in makeup_sessions:
        makeups_by_date.setdefault(ms.makeup_date.isoformat(), []).append(ms)
        compensated_originals.add((ms.original_date.isoformat(), ms.class_id, ms.subject_id, ms.period_number))

    while day <= term.end_date:
        is_working, day_events, is_closed, is_suppressed = day_state(day)
        matching = [(row, slots.get(row.slot_id)) for row in weekly_rows
                    if slots.get(row.slot_id) and slots[row.slot_id].day == day.strftime("%A")]
        if is_working or is_closed or is_suppressed:
            for row, slot in matching:
                results.append({
                    "date": day.isoformat(), "weekday": day.strftime("%A"),
                    "status": "scheduled" if is_working else ("cancelled_suppressed" if is_suppressed else "cancelled_holiday"),
                    "class_id": row.class_id, "subject_id": row.subject_id,
                    "teacher_id": row.teacher_id, "room_id": row.room_id,
                    "slot_id": row.slot_id, "period_number": slot.period_number,
                    "event_titles": [event.title for event in day_events],
                    "suggested_replacement_date": None,
                })
        # Inject make-up sessions for this day
        for ms in makeups_by_date.get(day.isoformat(), []):
            results.append({
                "date": day.isoformat(),
                "weekday": day.strftime("%A"),
                "status": "makeup_session",
                "class_id": ms.class_id,
                "subject_id": ms.subject_id,
                "teacher_id": ms.teacher_id,
                "room_id": ms.room_id,
                "slot_id": ms.slot_id,
                "period_number": ms.period_number,
                "event_titles": [f"Make-Up: {ms.reason}"],
                "original_date": ms.original_date.isoformat(),
                "makeup_id": ms.session_id,
            })

        day += timedelta(days=1)
    return {
        "term": serialize_term(term),
        "version": None,
        "total_sessions": sum(item["status"] in ("scheduled", "makeup_session") for item in results),
        "cancelled_sessions": sum(item["status"] == "cancelled_holiday" for item in results),
        "makeup_sessions_count": len(makeup_sessions),
        "sessions": results,
        "source": "legacy_weekly_template",
        "note": "No semester version exists yet; showing the legacy weekly template.",
    }


@router.get("/terms/{term_id}/export.ics")
def export_icalendar(
    term_id: int,
    filter: str = Query(default="all"),  # all | holidays | exams | closures
    db: Session = Depends(get_db),
):
    """Generate standard RFC 5545 iCalendar data for the academic term."""
    from datetime import timedelta
    term = get_term_or_404(db, term_id)
    query = db.query(CalendarEvent).filter(CalendarEvent.term_id == term_id, CalendarEvent.approval_status == "approved")
    if filter == "holidays":
        query = query.filter(CalendarEvent.event_type.in_(["holiday", "closure"]))
    elif filter == "exams":
        query = query.filter(CalendarEvent.event_type == "exam")
    elif filter == "closures":
        query = query.filter(CalendarEvent.is_closure == True)

    events = query.order_by(CalendarEvent.start_date).all()
    now_str = datetime.utcnow().strftime("%Y%m%dT%H%M%SZ")

    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//TimetablePro//Academic Calendar//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        f"X-WR-CALNAME:{term.term_name} - {term.academic_year}",
        f"X-WR-TIMEZONE:{term.timezone or 'Asia/Kolkata'}",
    ]

    for evt in events:
        start_val = evt.start_date.strftime("%Y%m%d")
        end_val = (evt.end_date + timedelta(days=1)).strftime("%Y%m%d")
        uid = f"timetablepro-term{term_id}-event{evt.event_id}@academic.pro"
        summary = evt.title.replace("\n", " ").replace(";", "\\;").replace(",", "\\,")
        desc_parts = [f"Type: {evt.event_type.title()}"]
        if getattr(evt, "target_scope", None):
            desc_parts.append(f"Scope: {evt.target_scope}")
        if getattr(evt, "reserved_rooms", None):
            desc_parts.append(f"Reserved Venues: {evt.reserved_rooms}")
        if evt.notes:
            desc_parts.append(f"Notes: {evt.notes}")
        description = "\\n".join(desc_parts).replace(";", "\\;")

        lines.extend([
            "BEGIN:VEVENT",
            f"UID:{uid}",
            f"DTSTAMP:{now_str}",
            f"DTSTART;VALUE=DATE:{start_val}",
            f"DTEND;VALUE=DATE:{end_val}",
            f"SUMMARY:{summary}",
            f"DESCRIPTION:{description}",
            f"CATEGORIES:{evt.event_type.upper()}",
            "STATUS:CONFIRMED",
            "END:VEVENT",
        ])

    lines.append("END:VCALENDAR")
    ics_body = "\r\n".join(lines) + "\r\n"

    filename = f"academic_calendar_{term.academic_year}_{term.term_name}".replace(" ", "_").replace("–", "-")
    return Response(
        content=ics_body,
        media_type="text/calendar; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}.ics"',
            "Cache-Control": "no-cache, no-store, must-revalidate",
        },
    )


@router.get("/terms/{term_id}/makeup-sessions")
def list_makeup_sessions(term_id: int, db: Session = Depends(get_db)):
    get_term_or_404(db, term_id)
    sessions = (
        db.query(MakeUpSession)
        .filter(MakeUpSession.term_id == term_id)
        .order_by(MakeUpSession.makeup_date.desc(), MakeUpSession.session_id.desc())
        .all()
    )
    return [serialize_makeup_session(s) for s in sessions]


@router.post("/terms/{term_id}/makeup-sessions", status_code=201)
def create_makeup_session(term_id: int, payload: MakeUpSessionCreate, db: Session = Depends(get_db)):
    term = get_term_or_404(db, term_id)
    if payload.makeup_date < term.start_date or payload.makeup_date > term.end_date:
        raise HTTPException(status_code=422, detail="Make-up date must fall within the academic term dates.")

    session = MakeUpSession(
        term_id=term_id,
        original_date=payload.original_date,
        makeup_date=payload.makeup_date,
        class_id=payload.class_id,
        subject_id=payload.subject_id,
        teacher_id=payload.teacher_id,
        room_id=payload.room_id,
        slot_id=payload.slot_id,
        period_number=payload.period_number,
        reason=payload.reason or "Compensatory lecture",
        status="approved",
        notes=payload.notes,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return serialize_makeup_session(session)


@router.delete("/terms/{term_id}/makeup-sessions/{session_id}", status_code=204)
def delete_makeup_session(term_id: int, session_id: int, db: Session = Depends(get_db)):
    session = db.query(MakeUpSession).filter(
        MakeUpSession.session_id == session_id,
        MakeUpSession.term_id == term_id,
    ).first()
    if not session:
        raise HTTPException(status_code=404, detail="Make-up session not found.")
    db.delete(session)
    db.commit()
    return None


@router.get("/terms/{term_id}/audit")
def get_term_audit(term_id: int, db: Session = Depends(get_db)):
    """Computes accreditation curriculum contact hours, syllabus pacing, and deficit health."""
    from datetime import timedelta
    from app.models.models import Class, Subject, Teacher, Timetable, TimeSlot
    term = get_term_or_404(db, term_id)

    events = db.query(CalendarEvent).filter(
        CalendarEvent.term_id == term_id,
        CalendarEvent.approval_status == "approved",
    ).all()
    working_days = set(json.loads(term.working_days_json or "[]"))

    total_term_days = 0
    working_days_count = 0
    closure_days_count = 0
    weekday_occurrences = {w: 0 for w in ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]}
    weekday_lost = {w: 0 for w in weekday_occurrences}

    cur = term.start_date
    while cur <= term.end_date:
        total_term_days += 1
        wname = cur.strftime("%A")
        weekday_occurrences[wname] += 1
        day_events = [e for e in events if e.start_date <= cur <= e.end_date]
        is_override = any(e.is_working_day_override for e in day_events)
        is_closed = any(e.is_closure for e in day_events) and not is_override
        is_working = (wname in working_days or is_override) and not is_closed
        if is_working:
            working_days_count += 1
        else:
            if is_closed:
                closure_days_count += 1
                weekday_lost[wname] += 1
        cur += timedelta(days=1)

    subjects = db.query(Subject).all()
    classes = {c.class_id: c for c in db.query(Class).all()}
    teachers = {t.teacher_id: t for t in db.query(Teacher).all()}
    slots = {s.slot_id: s for s in db.query(TimeSlot).all()}
    timetable_rows = db.query(Timetable).all()
    makeups = db.query(MakeUpSession).filter(MakeUpSession.term_id == term_id, MakeUpSession.status == "approved").all()

    num_working_weekdays = max(len(working_days), 1)
    effective_weeks = round(working_days_count / num_working_weekdays, 1)

    subject_audits = []
    for sub in subjects:
        sub_rows = [r for r in timetable_rows if r.subject_id == sub.subject_id]
        target_hours = sub.periods_per_week * 14

        actual_sessions = 0
        for r in sub_rows:
            slot = slots.get(r.slot_id)
            if not slot:
                continue
            day_name = slot.day
            total_days = weekday_occurrences.get(day_name, 0)
            lost_days = weekday_lost.get(day_name, 0)
            actual_sessions += max(total_days - lost_days, 0)

        sub_makeups = [m for m in makeups if m.subject_id == sub.subject_id]
        compensated_hours = len(sub_makeups)
        total_delivered = actual_sessions + compensated_hours
        deficit = target_hours - total_delivered

        if deficit <= 0:
            health = "healthy"
        elif deficit <= 2:
            health = "minor_deficit"
        else:
            health = "critical_deficit"

        cls_obj = classes.get(sub.class_id)
        t_id = sub_rows[0].teacher_id if sub_rows else None
        t_obj = teachers.get(t_id) if t_id else None

        subject_audits.append({
            "subject_id": sub.subject_id,
            "subject_name": sub.subject_name,
            "subject_type": sub.subject_type,
            "class_id": sub.class_id,
            "class_name": cls_obj.class_name if cls_obj else f"Class #{sub.class_id}",
            "teacher_name": t_obj.teacher_name if t_obj else "Unassigned",
            "periods_per_week": sub.periods_per_week,
            "target_hours": target_hours,
            "actual_hours": actual_sessions,
            "compensated_hours": compensated_hours,
            "total_delivered": total_delivered,
            "deficit_hours": max(deficit, 0),
            "surplus_hours": max(-deficit, 0),
            "health_status": health,
            "completion_percentage": min(round((total_delivered / target_hours) * 100, 1), 100) if target_hours > 0 else 100,
        })

    return {
        "term": serialize_term(term),
        "total_calendar_days": total_term_days,
        "net_working_days": working_days_count,
        "closure_days": closure_days_count,
        "effective_teaching_weeks": effective_weeks,
        "subject_audits": subject_audits,
        "overall_health": "needs_attention" if any(s["health_status"] == "critical_deficit" for s in subject_audits) else "on_track",
    }


@router.patch("/events/{event_id}")
def update_event(event_id: int, payload: EventCreate, db: Session = Depends(get_db)):
    event = db.query(CalendarEvent).filter(CalendarEvent.event_id == event_id).first()
    if not event:
        raise HTTPException(status_code=404, detail="Calendar event not found.")
    term = get_term_or_404(db, event.term_id)
    if payload.start_date < term.start_date or payload.end_date > term.end_date:
        raise HTTPException(status_code=422, detail="Calendar events must fall within the selected term dates.")
    if payload.preferred_replacement_date and not (term.start_date <= payload.preferred_replacement_date <= term.end_date):
        raise HTTPException(status_code=422, detail="Preferred replacement date must fall within the selected term.")
    overlaps = _overlapping_events(
        db.query(CalendarEvent).filter(
            CalendarEvent.term_id == event.term_id,
            CalendarEvent.start_date <= payload.end_date,
            CalendarEvent.end_date >= payload.start_date,
            CalendarEvent.approval_status != "rejected",
        ).all(),
        payload.start_date,
        payload.end_date,
        exclude_event_id=event.event_id,
    )
    if overlaps and payload.approval_status == "approved":
        # Approval must not silently resolve date conflicts. The administrator
        # must edit/remove the conflicting entry first, then approve again.
        conflict_summary = [
            {
                "event_id": item.event_id,
                "title": item.title,
                "start_date": item.start_date.isoformat(),
                "end_date": item.end_date.isoformat(),
                "approval_status": item.approval_status,
            }
            for item in overlaps
        ]
        raise HTTPException(
            status_code=409,
            detail={
                "message": "This calendar entry overlaps another entry. Resolve the date overlap before approving it.",
                "overlaps": conflict_summary,
            },
        )
    event_data = payload.model_dump()
    if overlaps:
        event_data["approval_status"] = "pending"
        review_note = "Overlaps another calendar entry; administrator review required."
        event_data["notes"] = f"{event_data.get('notes') or ''} {review_note}".strip()
    for field, value in event_data.items():
        setattr(event, field, value)
    db.commit()
    db.refresh(event)
    return serialize_event(event)


@router.delete("/events/{event_id}", status_code=204)
def delete_event(event_id: int, db: Session = Depends(get_db)):
    event = db.query(CalendarEvent).filter(CalendarEvent.event_id == event_id).first()
    if not event:
        raise HTTPException(status_code=404, detail="Calendar event not found.")
    db.delete(event)
    db.commit()
    return None
